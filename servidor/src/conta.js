// a conta do evento, a mesma do app.js: o que vale da sala, quem deve quanto pra quem e como se divide um gasto novo.
// Função pura, sem rede. O aviso, o cron e o MCP usam; o specs/unidade/conta.test.mjs confere contra o app.js

const ID = /^[a-z0-9]{1,32}$/;

/** a lista do Firebase vem como array ou como objeto de índices */
export const valores = (x) =>
  (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []).filter(Boolean);

/** o saldo de cada um em centavos, na ordem da gente: a mesma conta do balances() do app.js (positivo = tem a
 * receber). Mexeu na conta do app.js, mexa aqui e no sw.js também @param {any} sala @returns {Map<string, number>} */
export function saldos(sala) {
  const b = new Map(
    valores(sala?.people)
      .filter((p) => typeof p.id === 'string')
      .map((p) => [p.id, 0]),
  );
  const fora = new Set(valores(sala?.deleted));
  for (const e of valores(sala?.expenses)) {
    const among = valores(e.among),
      ids = among.filter((id) => b.has(id)),
      c = Math.round(+e.amount * 100);
    if (fora.has(e.id) || !Number.isFinite(c) || !ids.length || !b.has(e.payer)) continue;
    b.set(e.payer, b.get(e.payer) + c);
    const p = partesDe(e, among, ids, c);
    ids.forEach((id, i) => b.set(id, b.get(id) - p[i]));
  }
  return semMigalha(b);
}

/** quanto cada um de `ids` paga num gasto, a mesma conta do shareOf() do app.js. As partes gravadas valem se fecham o
 * valor (o gasto novo dividido igual grava as partes com o centavo em quem pagou); senão divide igual, e o centavo que
 * sobra vai pros primeiros
 * @param {any} e @param {string[]} among @param {string[]} ids @param {number} c @returns {number[]} */
function partesDe(e, among, ids, c) {
  const partes =
    e.shares && typeof e.shares === 'object' ? among.map((id) => Math.max(0, Math.round(+e.shares[id] || 0))) : null;
  const certas = partes && partes.reduce((a, x) => a + x, 0) === c;
  const n = ids.length,
    base = Math.floor(c / n);
  if (certas) return ids.map((id) => partes[among.indexOf(id)]);
  return ids.map((_, i) => base + (i < c - base * n ? 1 : 0));
}

/** até 2 centavos ninguém cobra: a mesma conta do semMigalha() do app.js @param {Map<string, number>} b */
function semMigalha(b) {
  for (const [k, v] of b) if (Math.abs(v) <= MIGALHA) b.set(k, 0);
  let sobra = 0;
  for (const v of b.values()) sobra += v;
  const maior = [...b.keys()]
    .filter((k) => Math.sign(b.get(k)) === Math.sign(sobra))
    .sort((x, y) => Math.abs(b.get(y)) - Math.abs(b.get(x)))[0];
  if (sobra && maior) b.set(maior, b.get(maior) - sobra);
  return b;
}
/** espelha o MIGALHA do app.js */
const MIGALHA = 2;

/** o saldo de `pessoa` em centavos (positivo = tem a receber) @param {any} sala @param {string} pessoa */
export const saldo = (sala, pessoa) => saldos(sala).get(pessoa) || 0;

/** quem paga quanto pra quem, a mesma conta do settlements() do app.js: o maior devedor paga o maior credor, na fila do
 * saldo sem os pagamentos (pagar uma parte não muda as duplas)
 * @param {any} sala @returns {{ de: string, pra: string, c: number }[]} */
export function acerto(sala) {
  const fila = saldos({ ...sala, expenses: valores(sala?.expenses).filter((e) => e.kind !== 'payment') }),
    vez = (x, y) => Math.abs(fila.get(y.id) || 0) - Math.abs(fila.get(x.id) || 0);
  const d = [],
    cr = [];
  for (const [id, v] of saldos(sala))
    if (v < 0) d.push({ id, c: -v });
    else if (v > 0) cr.push({ id, c: v });
  d.sort(vez);
  cr.sort(vez);
  const st = [];
  let i = 0,
    j = 0;
  while (i < d.length && j < cr.length) {
    const v = Math.min(d[i].c, cr[j].c);
    st.push({ de: d[i].id, pra: cr[j].id, c: v });
    d[i].c -= v;
    cr[j].c -= v;
    if (!d[i].c) i++;
    if (!cr[j].c) j++;
  }
  return st;
}

/** o texto cortado como o str() do app.js: em unidade UTF-16 (é o que o .validate conta), sem deixar meio emoji no fim
 * @param {any} v @param {number} n */
const texto = (v, n) => {
  if (typeof v !== 'string') return '';
  const t = v.slice(0, n);
  return /[\uD800-\uDBFF]$/.test(t) ? t.slice(0, -1) : t;
};
const okId = (id) => typeof id === 'string' && ID.test(id);
const doisDecimais = (v) => Math.round(+v * 100) / 100;

/** um gasto se divide entre até 100 pessoas: espelha o RACHA_MAX do app.js */
export const RACHA_MAX = 100;

/** a sala no formato que o app grava e que o banco aceita: a mesma lista branca do clean() do app.js. Quem grava a
 * sala daqui passa por ela, senão um campo velho recusaria a gravação inteira. A diferença pro app: a lista que o
 * Firebase devolve como objeto (índice com buraco) também vale, pra uma gravação daqui nunca apagar o que já estava lá
 * @param {any} d */
export function limpa(d) {
  if (!d || typeof d !== 'object') return null;
  const autor = (e) => ({
    ...(typeof e.by === 'string' ? { by: texto(e.by, 30) } : {}),
    ...(okId(e.byId) ? { byId: e.byId } : {}),
  });
  const people = valores(d.people)
    .filter((p) => okId(p.id) && texto(p.name, 30).trim())
    .map((p) => ({ id: p.id, name: texto(p.name, 30), at: +p.at || 0 }));
  const expenses = valores(d.expenses).flatMap((e) => {
    const among = valores(e.among);
    if (!okId(e.id) || !okId(e.payer) || !Number.isFinite(+e.amount)) return [];
    if (!among.length || among.length > RACHA_MAX || !among.every(okId)) return [];
    const pago = e.kind === 'payment';
    const o = {
      id: e.id,
      desc: texto(e.desc, 60),
      amount: doisDecimais(e.amount),
      payer: e.payer,
      among: [...among],
      at: +e.at || 0,
      ...(pago ? { kind: 'payment' } : {}),
      ...(pago && e.forgiven === true ? { forgiven: true } : {}),
      ...autor(e),
    };
    if (e.shares && typeof e.shares === 'object') {
      const partes = Object.fromEntries(among.map((id) => [id, Math.max(0, Math.round(+e.shares[id] || 0))]));
      // partes que não fecham o valor viram divisão igual
      if (among.reduce((s, id) => s + partes[id], 0) === Math.round(o.amount * 100)) o.shares = partes;
    }
    return [o];
  });
  const gone = valores(d.gone)
    .filter((g) => okId(g.id) && Number.isFinite(+g.amount))
    .map((g) => ({
      id: g.id,
      desc: texto(g.desc, 60),
      amount: doisDecimais(g.amount),
      at: +g.at || 0,
      by: texto(g.by, 30),
      ...(okId(g.byId) ? { byId: g.byId } : {}),
      goneAt: +g.goneAt || 0,
      ...(okId(g.to) ? { to: g.to } : {}),
      ...(okId(g.lostTo) ? { lostTo: g.lostTo } : {}),
    }));
  return {
    v: 2,
    name: texto(d.name, 40),
    updatedAt: +d.updatedAt || 0,
    people,
    expenses,
    deleted: valores(d.deleted).filter(okId),
    gone,
  };
}

/** as partes de um gasto novo dividido igual que não fecha no centavo, a mesma conta do sharesGirando() do app.js: quem
 * pagou e divide fica com o centavo que sobra; se ele está fora, o centavo começa numa pessoa que anda com `pos`, a
 * posição do gasto na lista. undefined quando fecha certinho (aí o app não grava partes)
 * @param {number} c o valor em centavos @param {string[]} ids quem divide, na ordem da turma
 * @param {number} pos @param {string} pagou @returns {Record<string, number> | undefined} */
export function partesIguais(c, ids, pos, pagou) {
  const n = ids.length;
  if (c % n === 0) return undefined;
  const cima = Math.ceil(c / n),
    resto = c - cima * (n - 1);
  if (ids.includes(pagou) && resto >= 0) return Object.fromEntries(ids.map((id) => [id, id === pagou ? resto : cima]));
  const base = Math.floor(c / n),
    sobram = c - base * n,
    ini = pos % n;
  return Object.fromEntries(ids.map((id, i) => [id, base + ((i - ini + n) % n < sobram ? 1 : 0)]));
}
