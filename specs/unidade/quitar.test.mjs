// quem deve toca em "quitei" e quem recebe toca em "recebi", cada um no seu aparelho e quase juntos: o banco tem que
// ficar com um pagamento só, senão a dívida vira ao contrário (#477). Aqui rodam o sync() e o marcaPago() de verdade,
// um por aparelho, contra o banco falso com a rede demorando
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { doApp } from './_recorte.mjs';

const { Banco } = createRequire(import.meta.url)('../_banco.cjs');
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const CONTA = ['MIGALHA', 'centavos', 'okId', 'apara', 'str', 'RACHA_MAX', 'clean', 'poda', 'canon', 'merge'].concat(
  ['shares', 'shareOf', 'balances', 'semMigalha', 'soma', 'settlements', 'nameOf', 'sorteia', 'uid'],
  ['CURRENCY', 'reais', 'comSifrao'],
);
const SYNC = ['DB', 'REDE_MS', 'SEM_REDE', 'roomUrl', 'noBanco', 'baixa', 'apiPut', 'renomeia', 'sync'].concat([
  'syncFresco',
  'commit',
  'marcaPago',
]);
// o que o sync e o quitar usam da página. O prazo da rede não segura o processo do teste aberto
const PAGINA = `
  let groupId = null, state = null, me = null, saving = false, deNovo = false, emCurso = Promise.resolve(), desenhado = '';
  const renomes = {}, aAvisar = new Set(), avisos = [], anim = { riscos: new Map() }, gaveta = {};
  const setTimeout = (f, ms) => globalThis.setTimeout(f, ms).unref();
  const fetch = (...a) => aba.rede(...a);
  const room = () => gaveta, setRoom = (k, v) => { gaveta[k] = structuredClone(v); };
  const cacheSave = () => setRoom('snapshot', state), render = () => {}, avisaPagos = () => {}, sincronizou = () => {};
  const setStatus = () => {}, cutucaApi = () => aAvisar.clear(), showLost = () => {}, toast = (t) => avisos.push(t);
  const semCartao = () => true, fechaPerdoado = () => {};
  const aba = { avisos, gaveta, get state() { return state; }, get parado() { return !saving; },
    entra(sala, quem, s) { groupId = sala; me = quem; state = s; } };
`;

const pessoas = [
  { id: 'ana', name: 'Ana', at: 1 },
  { id: 'bia', name: 'Bia', at: 2 },
  { id: 'caio', name: 'Caio', at: 3 },
];
const gasto = (id, reais, payer, among) => ({ id, desc: id, amount: reais, payer, among, at: 10 });
/** a Ana pagou R$ 100,00 dela com a Bia: a Bia deve R$ 50,00 pra Ana */
const CHURRAS = {
  v: 2,
  name: 'churras',
  updatedAt: 1,
  people: pessoas,
  expenses: [gasto('g1', 100, 'ana', ['ana', 'bia'])],
};

/** um evento no banco falso e quantos aparelhos quiser nele, cada um com a rede dele */
function evento(sala = CHURRAS) {
  const banco = new Banco(),
    id = banco.sala(structuredClone(sala));
  /** @param {number} rede ida e volta em ms; com `semRede`, todo pedido falha */
  const aparelho = (quem, rede) => {
    const app = doApp([...CONTA, ...SYNC], PAGINA, ['aba']),
      { aba } = app;
    aba.entra(id, quem, structuredClone(app.clean(sala)));
    aba.rede = async (url, op) => {
      if (aba.semRede) throw new Error('sem rede');
      await espera(rede / 2);
      const u = new URL(url),
        cab = Object.fromEntries(Object.entries(op.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      const r = await banco.responde(op.method || 'GET', u.pathname + u.search, cab, op.body);
      await espera(rede / 2);
      const etag = r.cabecalhos?.etag ?? null;
      return { ok: r.status < 300, status: r.status, json: async () => r.corpo, headers: { get: () => etag } };
    };
    /** toca em quitei (ou recebi) e espera subir */
    const paga = async (cents, de = 'bia', pra = 'ana', perdoa = false) => {
      const pago = await app.marcaPago(de, pra, cents, perdoa);
      if (pago) app.commit();
      while (!aba.parado) await espera(1);
      return pago;
    };
    return { ...app, aba, paga };
  };
  const noBanco = () => app0.clean(banco.arvore.rooms[id]);
  const app0 = doApp(CONTA, 'let state = null;');
  return {
    banco,
    aparelho,
    anota: (...e) => banco.arvore.rooms[id].expenses.push(...e),
    pagos: () =>
      noBanco()
        .expenses.filter((e) => e.kind === 'payment')
        .map((e) => app0.centavos(e)),
    falta: () => app0.settlements(app0.balances(noBanco())).map((t) => [t.from, t.to, t.cents]),
  };
}

test('os dois marcando quase juntos: um pagamento só, seja qual for a rede e o intervalo', async () => {
  // um cenário por combinação, todos ao mesmo tempo. A rede vai de igual nos dois a bem mais lenta num deles
  const casos = [];
  for (const [redeBia, redeAna] of [
    [20, 20],
    [100, 100],
    [20, 100],
    [100, 20],
  ])
    for (const intervalo of [0, 5, 10, 20, 30, 50, 80, 120, 180])
      for (const quem of ['bia', 'ana']) casos.push({ redeBia, redeAna, intervalo, primeiro: quem });
  await Promise.all(
    casos.map(async (c) => {
      const ev = evento(),
        bia = ev.aparelho('bia', c.redeBia),
        ana = ev.aparelho('ana', c.redeAna);
      const [um, outro] = c.primeiro === 'bia' ? [bia, ana] : [ana, bia];
      await Promise.all([um.paga(5000), espera(c.intervalo).then(() => outro.paga(5000))]);
      assert.deepEqual(ev.pagos(), [5000], JSON.stringify(c));
      assert.deepEqual(ev.falta(), [], JSON.stringify(c));
      // e as duas notas ficam iguais ao banco
      for (const x of [bia, ana]) {
        await x.sync();
        assert.deepEqual(x.settlements(x.balances(x.aba.state)), [], JSON.stringify(c));
      }
    }),
  );
});
