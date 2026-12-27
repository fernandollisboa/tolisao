// o código pessoal de Meus eventos: quando a lista vai pro servidor (só se mudou, ou uma vez por mês, que o plano grátis
// conta gravação), o que vai nela, e o cancelar no meio de um envio. O servidor de verdade está em
// servidor/test/leitura.test.mjs; criar, copiar e cancelar na tela, no meus-eventos.feature
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_EVENTOS } from '../../servidor/src/leitura.js';
import { doApp } from './_recorte.mjs';

const DIA = 86400000;
const sala = (n) => n.toString(16).padStart(64, '0');
const C = { code: 'c'.repeat(32), tok: 't'.repeat(32), sent: '[]' };
/** um aparelho com esses eventos (do último mexido pro mais velho) e esse código guardado */
const aparelho = (eventos, codigo) => {
  const app = doApp(
    ['MAX_NO_CODIGO', 'RENOVA_CODIGO_DIAS', 'meuCodigo', 'listaDoCodigo', 'atualizaCodigo'],
    `let dev = {}, mandandoCodigo = false, evs = [], status = 200, noMeio = () => {}; const pedidos = [];
     const device = () => dev, setDevice = (k, v) => { if (v === undefined) delete dev[k]; else dev[k] = v; };
     const meusEventos = () => evs;
     const postaApi = async (rota, corpo) => { pedidos.push({ rota, ...corpo }); await null; noMeio(); if (!status) throw new Error('sem rede'); return { ok: status < 300, status }; };
     const cel = { pedidos, dev, eventos(e) { evs = e; }, status(s) { status = s; }, noMeio(f) { noMeio = f; } };`,
    ['cel'],
  );
  app.cel.eventos(eventos);
  if (codigo) app.cel.dev.readCode = codigo;
  return app;
};
const EVS = [
  { id: sala(2), me: 'lia', code: 'praia-k7f3q9' },
  { id: sala(3), me: null, code: 'bar' },
  { id: sala(1), me: 'lia2', code: 'churras' },
];

test('a lista leva só o id do evento e quem eu sou, sem o código dele, e o que eu não sei quem sou fica de fora', () => {
  assert.deepEqual(aparelho(EVS).listaDoCodigo(), [
    { sala: sala(1), me: 'lia2' },
    { sala: sala(2), me: 'lia' },
  ]);
});

test('o teto é o mesmo do servidor, e ficam os últimos mexidos', () => {
  const muitos = Array.from({ length: 60 }, (_, i) => ({ id: sala(i), me: 'lia' })),
    { listaDoCodigo, MAX_NO_CODIGO } = aparelho(muitos);
  assert.equal(MAX_NO_CODIGO, MAX_EVENTOS);
  assert.deepEqual(listaDoCodigo().map((e) => e.sala), muitos.slice(0, MAX_EVENTOS).map((e) => e.id));
});

test('sem código, ou com ele estragado, nada sai do aparelho', async () => {
  for (const c of [undefined, 'x', {}, { ...C, tok: 'curto' }]) {
    const { atualizaCodigo, cel } = aparelho(EVS, c);
    await atualizaCodigo();
    assert.deepEqual(cel.pedidos, []);
  }
});

test('a lista vai quando muda, e não vai de novo quando só a ordem mudou', async () => {
  const { atualizaCodigo, cel } = aparelho(EVS, { ...C, at: Date.now() });
  await atualizaCodigo();
  await atualizaCodigo();
  cel.eventos([...EVS].reverse());
  await atualizaCodigo();
  assert.equal(cel.pedidos.length, 1);
  assert.deepEqual(cel.pedidos[0], {
    rota: '/leitura/guarda',
    codigo: C.code,
    tok: C.tok,
    eventos: [
      { sala: sala(1), me: 'lia2' },
      { sala: sala(2), me: 'lia' },
    ],
  });
  // esqueci um evento: a lista nova vai
  cel.eventos(EVS.slice(0, 1));
  await atualizaCodigo();
  assert.deepEqual(cel.pedidos[1].eventos, [{ sala: sala(2), me: 'lia' }]);
});

test('sem mudar nada, a lista se renova uma vez por mês, antes de o servidor apagar', async () => {
  const { atualizaCodigo, cel, RENOVA_CODIGO_DIAS } = aparelho([], { ...C, at: Date.now() - 29 * DIA });
  await atualizaCodigo();
  assert.equal(cel.pedidos.length, 0);
  cel.dev.readCode.at = Date.now() - RENOVA_CODIGO_DIAS * DIA;
  await atualizaCodigo();
  await atualizaCodigo();
  assert.equal(cel.pedidos.length, 1);
});

test('falhou a rede ou o servidor: a lista vai na próxima, e o código fica', async () => {
  for (const s of [0, 429, 500]) {
    const { atualizaCodigo, cel, meuCodigo } = aparelho(EVS, { ...C, at: Date.now() - 40 * DIA });
    cel.status(s);
    await atualizaCodigo();
    assert.equal(meuCodigo().sent, '[]');
    cel.status(200);
    await atualizaCodigo();
    assert.equal(cel.pedidos.length, 2);
    assert.notEqual(meuCodigo().sent, '[]');
  }
});

test('o servidor não conhece mais o código: sai do aparelho, menos o que acabou de nascer', async () => {
  for (const [dias, fica] of [
    [40, false],
    [0, true],
  ]) {
    const { atualizaCodigo, cel, meuCodigo } = aparelho(EVS, { ...C, at: Date.now() - dias * DIA });
    cel.status(404);
    await atualizaCodigo();
    assert.equal(!!meuCodigo(), fica);
  }
});

test('cancelei enquanto a lista ia: o código não volta pro aparelho', async () => {
  const { atualizaCodigo, cel, meuCodigo } = aparelho(EVS, { ...C, at: Date.now() });
  cel.noMeio(() => delete cel.dev.readCode);
  await atualizaCodigo();
  assert.equal(meuCodigo(), null);
});
