// o /avisa por dentro: o formato do push, a marca de "já avisou", o formato velho do lançamento, o 404 de quem não
// avisa, a cota do KV, a inscrição morta e a assinatura VAPID. Quem é avisado e quem não está em
// specs/features/aviso.feature.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import m from './_mundo.cjs';
import { jwt, deB64url } from '../src/vapid.js';

const { Mundo, SALA } = m;
const novo = async (t) => {
  const w = await new Mundo().liga();
  w.sala = {
    name: 'churras',
    updatedAt: w.agora,
    people: [
      { id: 'ana', name: 'Ana' },
      { id: 'bia', name: 'Bia' },
    ],
    expenses: [],
  };
  t.after(() => w.desliga());
  return w;
};
/** a Bia pagou R$ 10 pra Ana há 1 segundo */
const pagamento = (w, o = {}) => ({
  id: 'pg1',
  kind: 'payment',
  amount: 10,
  payer: 'bia',
  among: ['ana'],
  by: 'Bia',
  byId: 'bia',
  at: w.agora - 1000,
  ...o,
});
const avisa = (w, id = 'pg1') => w.pede('/avisa', { corpo: { sala: SALA, id } });

test('o push vai vazio, com TTL e a assinatura VAPID', async (t) => {
  const w = await novo(t);
  w.sala.expenses.push(pagamento(w));
  await w.inscreve('ana', 1);
  assert.deepEqual((await avisa(w)).corpo, { avisados: 1 });
  const [e] = w.enviados;
  assert.equal(e.headers['Content-Length'], '0'); // o push vai vazio: o sw.js relê o evento
  assert.ok(+e.headers.TTL > 0);
  assert.match(e.headers.Authorization, new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${w.env.VAPID_PUBLIC}$`));
  assert.equal(e.body, undefined);
});

test('a marca de "já avisou" vale 1 dia, e o segundo pedido responde repetido', async (t) => {
  const w = await novo(t);
  w.sala.expenses.push(pagamento(w));
  await w.inscreve('ana', 1);
  await avisa(w);
  assert.equal(w.env.KV.m.get(`avisado:${SALA}:pg1`).ttl, 86400);
  assert.deepEqual((await avisa(w)).corpo, { avisados: 0, repetido: true });
  assert.equal(w.enviados.length, 1);
});

test('lançamento de aparelho antigo, que só guardou o nome de quem anotou, também não avisa quem anotou', async (t) => {
  const w = await novo(t);
  w.sala.expenses.push({ id: 'g2', amount: 20, payer: 'bia', among: ['ana', 'bia'], by: 'Bia', at: w.agora - 1000 });
  await w.inscreve('ana', 1);
  await w.inscreve('bia', 9);
  await avisa(w, 'g2');
  assert.deepEqual(w.avisados(), [1]);
});

test('lançamento velho, do futuro, apagado ou que não existe responde 404 e não avisa', async (t) => {
  const w = await novo(t);
  const velho = w.agora - 11 * 60_000;
  w.sala.expenses.push(
    { id: 'gvelho', amount: 20, payer: 'bia', among: ['ana'], byId: 'bia', at: velho },
    { id: 'gapagado', amount: 20, payer: 'bia', among: ['ana'], byId: 'bia', at: w.agora - 1000 },
    pagamento(w, { id: 'pvelho', at: velho }),
    pagamento(w, { id: 'pfuturo', at: w.agora + 5 * 60_000 }),
    pagamento(w, { id: 'psemquem', among: [] }),
    pagamento(w, { id: 'psemhora', at: undefined }),
  );
  w.sala.deleted = ['gapagado'];
  await w.inscreve('ana', 1);
  for (const id of ['gvelho', 'gapagado', 'pvelho', 'pfuturo', 'psemquem', 'psemhora', 'naoexiste'])
    assert.equal((await avisa(w, id)).status, 404, id);
  assert.equal(w.enviados.length, 0);
});

test('banco fora do ar responde 502', async (t) => {
  const w = await novo(t);
  w.bancoFora = true;
  assert.equal((await avisa(w)).status, 502);
});

test('sem ninguém inscrito, o aviso não grava nada no KV', async (t) => {
  const w = await novo(t);
  w.sala.expenses.push(pagamento(w));
  assert.deepEqual((await avisa(w)).corpo, { avisados: 0 });
  assert.equal(w.env.KV.gravacoes, 0);
});

test('quem divide o gasto vindo como objeto de índices (o Firebase faz isso) também é avisado', async (t) => {
  const w = await novo(t);
  w.sala.expenses.push({ id: 'g1', amount: 20, payer: 'ana', among: { 0: 'ana', 1: 'bia' }, byId: 'ana', at: w.agora });
  w.sala.people = { 0: w.sala.people[0], 1: w.sala.people[1] };
  await w.inscreve('bia', 9);
  await avisa(w, 'g1');
  assert.deepEqual(w.avisados(), [9]);
});

test('a inscrição que o serviço de push diz que morreu (410 ou 404) sai do KV', async (t) => {
  for (const status of [410, 404]) {
    const w = await novo(t);
    w.sala.expenses.push(pagamento(w));
    await w.inscreve('ana', 1);
    w.statusPush = status;
    assert.deepEqual((await avisa(w)).corpo, { avisados: 0 });
    assert.deepEqual(await w.aparelhos('ana'), [], String(status));
  }
});

test('outro erro do serviço de push (500) não apaga a inscrição', async (t) => {
  const w = await novo(t);
  w.sala.expenses.push(pagamento(w));
  await w.inscreve('ana', 1);
  w.statusPush = 500;
  await avisa(w);
  assert.deepEqual(await w.aparelhos('ana'), [1]);
});

const dec = (x) => JSON.parse(new TextDecoder().decode(deB64url(x)));

test('o token VAPID é ES256, diz quem manda, pra quem e até quando, e confere com a chave pública', async (t) => {
  const w = await novo(t);
  const agora = 1800000000;
  const token = await jwt('https://fcm.googleapis.com/fcm/send/abc', w.env, agora);
  const [c, p, s] = token.split('.');
  assert.deepEqual(dec(c), { typ: 'JWT', alg: 'ES256' });
  assert.deepEqual(dec(p), { aud: 'https://fcm.googleapis.com', exp: agora + 12 * 3600, sub: 'https://tolisa.com.br' });
  const pub = await crypto.subtle.importKey(
    'raw',
    deB64url(w.env.VAPID_PUBLIC),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  assert.equal(deB64url(s).length, 64);
  assert.ok(
    await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pub,
      deB64url(s),
      new TextEncoder().encode(`${c}.${p}`),
    ),
  );
});
