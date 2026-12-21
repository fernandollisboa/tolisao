// as regras do database.rules.json rodadas aqui, como o Firebase roda, sem o emulador (que é Java e pesa).
// Usam: o _banco.cjs (toda leitura e escrita dos testes e do npm run dev), o _regras.cjs (o pix)
// e o specs/unidade (o clean() contra o .validate das salas).
// Só o que as nossas regras usam: val, exists, isString, isNumber, child, parent, hasChildren e o .matches() da string.

/** o newData/data do Firebase em volta de um valor; `pai` é o snapshot de cima (o parent()) */
const snap = (v, pai = null) => {
  const s = {
    val: () => v ?? null,
    exists: () => v != null,
    isString: () => typeof v === 'string',
    isNumber: () => typeof v === 'number',
    child: (k) => snap(v?.[k], s),
    parent: () => pai,
    hasChildren: (ks) => ks.every((k) => v?.[k] != null),
  };
  return s;
};

/** uma expressão de regra (".write", ".validate") com as variáveis ($room, data, newData…): true ou false */
const avalia = (expr, vars) => {
  if (typeof expr === 'boolean') return expr;
  String.prototype.matches = function (re) { return re.test(String(this)); };
  try { return new Function(...Object.keys(vars), `return (${expr});`)(...Object.values(vars)) === true; }
  finally { delete String.prototype.matches; }
};

/** o .validate de cada nó gravado, do `no` (a regra) pra baixo, como o Firebase faz num PUT do `valor` inteiro.
 *  Filho sem regra própria cai no curinga ($i, $outro…), que vira variável com o nome da chave; sem curinga, passa.
 *  Devolve a lista do que foi recusado, com o caminho (vazia: aceitou) */
function valida(no, valor, vars = {}, caminho = '', pai = null) {
  if (valor == null) return []; // o Firebase não guarda null: nada a validar
  const novo = snap(valor, pai), erros = [];
  if ('.validate' in no && !avalia(no['.validate'], { ...vars, newData: novo })) erros.push(caminho || '/');
  if (typeof valor !== 'object') return erros;
  const curinga = Object.keys(no).find((k) => k.startsWith('$'));
  for (const [k, v] of Object.entries(valor)) {
    const r = no[k] ?? (curinga && no[curinga]);
    if (r) erros.push(...valida(r, v, no[k] ? vars : { ...vars, [curinga]: k }, `${caminho}/${k}`, novo));
  }
  return erros;
}

/** o valor no caminho da árvore (null se não tem) */
const pega = (arvore, partes) => partes.reduce((n, p) => (n != null && typeof n === 'object' ? n[p] : null), arvore) ?? null;

/** o Firebase não guarda null, lista vazia nem objeto vazio: some a chave (lista com buraco fica com null no buraco) */
const comoFirebase = (v) => {
  if (v === null || typeof v !== 'object') return v ?? undefined;
  if (Array.isArray(v)) {
    const l = v.map(comoFirebase);
    return l.some((x) => x !== undefined) ? l.map((x) => x ?? null) : undefined;
  }
  const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, comoFirebase(x)]).filter(([, x]) => x !== undefined));
  return Object.keys(o).length ? o : undefined;
};

/** os nós de regra do caminho (['rooms', '<hash>']), da raiz até o fim, descendo pelo nome ou pelo curinga
 *  ($room vira variável); cada um com as variáveis que valem nele. Onde a regra acaba, o resto fica sem nó */
function acha(regras, partes) {
  let no = regras.rules, vars = {};
  const nos = [{ no, vars }];
  for (const p of partes) {
    const k = no && (Object.hasOwn(no, p) ? p : Object.keys(no).find((c) => c.startsWith('$')));
    no = k ? no[k] : null;
    if (k && k !== p) vars = { ...vars, [k]: p };
    nos.push({ no, vars });
  }
  return nos;
}

/** o GET: algum .read do caminho deixa (o de cima vale pra baixo; o do filho não abre o pai) */
function podeLer(regras, arvore, partes) {
  return acha(regras, partes).some(
    ({ no, vars }, i) => no && '.read' in no && avalia(no['.read'], { ...vars, data: snap(pega(arvore, partes.slice(0, i))) }),
  );
}

/** o PUT do `novo` no caminho, como o Firebase: em cada nível, data é o que tem e newData é como fica.
 *  Algum .write do caminho tem que deixar; se sobrar valor, passam o .validate de cada nível de cima
 *  e o do nó gravado e de tudo abaixo dele (o .validate não roda em null, então apagar só pede o .write) */
function podeGravar(regras, arvore, partes, novo) {
  const nos = acha(regras, partes),
    antes = nos.map((_, i) => pega(arvore, partes.slice(0, i))),
    depois = [comoFirebase(novo) ?? null];
  for (let i = partes.length - 1; i >= 0; i--) {
    const pai = antes[i] != null && typeof antes[i] === 'object' ? antes[i] : {};
    depois.unshift(comoFirebase({ ...pai, [partes[i]]: depois[0] }) ?? null);
  }
  const vars = (i) => ({ ...nos[i].vars, data: snap(antes[i]), newData: snap(depois[i]) });
  if (!nos.some(({ no }, i) => no && '.write' in no && avalia(no['.write'], vars(i)))) return false;
  const fim = partes.length;
  for (let i = 0; i < fim; i++) {
    const { no } = nos[i];
    if (no && '.validate' in no && depois[i] != null && !avalia(no['.validate'], vars(i))) return false;
  }
  return !nos[fim].no || valida(nos[fim].no, depois[fim], { ...nos[fim].vars, data: snap(antes[fim]) }).length === 0;
}

module.exports = { snap, avalia, valida, pega, comoFirebase, acha, podeLer, podeGravar };
