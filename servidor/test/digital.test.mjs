// a passkey por dentro: a assinatura, o desafio, a origem, o rpId, a presença, o contador, o pedido torto e o DER.
// É a parte de segurança da digital; o que a pessoa vê (a lista volta, a digital de outro celular não traz nada, a
// lista junta) está em specs/features/digital.feature.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import m from './_mundo.cjs';
import { b64, deB64, derPraCru, limpaEventos } from '../src/digital.js';

const { Mundo, celular, cruPraDer } = m;
const LISTA = [{ code: 'churras-k7f3q9', me: 'ana' }];

/** a API no ar e um celular com digital; `guardada` já cadastra a passkey com a LISTA */
async function novo(t, { guardada = true } = {}) {
  const w = await new Mundo().liga();
  t.after(() => w.desliga());
  w.celular = await celular();
  if (guardada) assert.equal((await guarda(w, await w.celular.cria(await desafio(w)), LISTA)).status, 201);
  return w;
}
const desafio = async (w) => (await w.pede('/digital/desafio', { corpo: {} })).corpo.desafio;
const guarda = (w, corpo, eventos = [], origem) => w.pede('/digital/guarda', { corpo: { ...corpo, eventos }, origem });
const entra = (w, corpo, origem) => w.pede('/digital/entra', { corpo, origem });
const assina = async (w, o) => w.celular.assina(await desafio(w), o);
const recusa = (r, status, erro) => assert.deepEqual({ status: r.status, corpo: r.corpo }, { status, corpo: { erro } });

test('entrar devolve a lista guardada', async (t) => {
  const w = await novo(t);
  const r = await entra(w, await assina(w));
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo.eventos, LISTA);
});

test('assinatura de outra chave não entra', async (t) => {
  const w = await novo(t);
  const outro = await celular();
  recusa(await entra(w, { ...(await outro.assina(await desafio(w))), id: w.celular.id }), 403, 'assinatura não bate');
});

test('assinatura mexida depois de assinar não entra', async (t) => {
  const w = await novo(t);
  const p = await assina(w);
  const a = deB64(p.autenticador);
  a[36] = 9; // o contador, depois da assinatura
  recusa(await entra(w, { ...p, autenticador: b64(a) }), 403, 'assinatura não bate');
});

test('o desafio vale uma vez só, e o inventado ou velho não passa', async (t) => {
  const w = await novo(t);
  const p = await assina(w);
  assert.equal((await entra(w, p)).status, 200);
  recusa(await entra(w, p), 403, 'desafio vencido');
  recusa(await entra(w, await w.celular.assina(b64(new Uint8Array(32)))), 403, 'desafio vencido');
  const d = await desafio(w);
  w.env.KV.poe(`desafio:${d}`, String(Date.now() - 6 * 60 * 1000));
  recusa(await entra(w, await w.celular.assina(d)), 403, 'desafio vencido');
});

test('o desafio vem com prazo de 5 minutos no KV', async (t) => {
  const w = await novo(t, { guardada: false });
  const d = await desafio(w);
  assert.equal(w.env.KV.m.get(`desafio:${d}`).ttl, 300);
});

test('outra origem não guarda nem entra, e gasta o desafio do mesmo jeito', async (t) => {
  const w = await novo(t, { guardada: false });
  const d = await desafio(w);
  recusa(await guarda(w, await w.celular.cria(d, { origem: 'https://tolisa.com.br.mal.com' })), 403, 'origem estranha');
  assert.equal(await w.env.KV.get(`desafio:${d}`), null);
  const v = await novo(t);
  recusa(await entra(v, await assina(v, { origem: 'https://mal.com' })), 403, 'origem estranha');
});

test('passkey de outro site (rpId) não guarda nem entra', async (t) => {
  const w = await novo(t);
  const outra = await celular();
  recusa(await guarda(w, await outra.cria(await desafio(w), { rpId: 'mal.com' })), 403, 'rpId estranho');
  recusa(await entra(w, await assina(w, { rpId: 'mal.com' })), 403, 'rpId estranho');
});

test('no localhost o rpId é localhost', async (t) => {
  const w = await novo(t, { guardada: false });
  const origem = 'http://localhost:8000';
  const r = await guarda(w, await w.celular.cria(await desafio(w), { origem, rpId: 'localhost' }), [], origem);
  assert.equal(r.status, 201);
});

test('sem a pessoa tocar no leitor, não entra', async (t) => {
  const w = await novo(t);
  recusa(await entra(w, await assina(w, { presente: false })), 403, 'ninguém tocou');
});

test('o contador só anda pra frente (passkey clonada não entra)', async (t) => {
  const w = await novo(t);
  assert.equal((await entra(w, await assina(w, { conta: 5 }))).status, 200);
  recusa(await entra(w, await assina(w, { conta: 5 })), 403, 'contador voltou');
  assert.equal((await entra(w, await assina(w, { conta: 6 }))).status, 200);
});

test('passkey sincronizada fica no 0 e entra gravando só o desafio', async (t) => {
  const w = await novo(t);
  await entra(w, await assina(w));
  const antes = w.env.KV.gravacoes;
  assert.equal((await entra(w, await assina(w))).status, 200);
  assert.equal(w.env.KV.gravacoes - antes, 1); // o desafio novo
});

test('guardar de novo responde quantos eventos ficaram', async (t) => {
  const w = await novo(t);
  const r = await guarda(w, await assina(w), [{ code: 'bar-a1b2c3', me: 'caio' }]);
  assert.deepEqual({ status: r.status, corpo: r.corpo }, { status: 200, corpo: { eventos: 2 } });
});

test('não se cadastra por cima de uma passkey que já existe', async (t) => {
  const w = await novo(t);
  assert.equal((await guarda(w, await w.celular.cria(await desafio(w)))).status, 409);
});

test('digital desconhecida não entra nem guarda', async (t) => {
  const w = await novo(t, { guardada: false });
  assert.equal((await entra(w, await assina(w))).status, 404);
  assert.equal((await guarda(w, await assina(w))).status, 404);
});

test('pedido de guardar torto leva 400 e não cadastra nada', async (t) => {
  const defeitos = {
    'código de evento em maiúscula': (b) => ({ ...b, eventos: [{ code: 'Maiúscula', me: 'ana' }] }),
    '"eu" com caractere estranho': (b) => ({ ...b, eventos: [{ code: 'ok', me: 'Ana!' }] }),
    'eventos que não são uma lista': (b) => ({ ...b, eventos: 'x' }),
    'mais de 100 eventos': (b) => ({
      ...b,
      eventos: Array.from({ length: 101 }, (_, i) => ({ code: `e${i}`, me: null })),
    }),
    'algoritmo que não é ES256': (b) => ({ ...b, alg: -257 }),
    'id com ../': (b) => ({ ...b, id: '../x' }),
    'dados que não são base64': (b) => ({ ...b, dados: 'não é base64' }),
  };
  for (const [defeito, estraga] of Object.entries(defeitos)) {
    const w = await novo(t, { guardada: false });
    const bom = { ...(await w.celular.cria(await desafio(w))), eventos: LISTA };
    assert.equal((await w.pede('/digital/guarda', { corpo: estraga(bom) })).status, 400, defeito);
    assert.equal([...w.env.KV.m.keys()].filter((k) => k.startsWith('digital:')).length, 0, defeito);
  }
});

test('a assinatura em DER volta a ser a r||s do WebCrypto, e a torta é recusada', () => {
  const r = new Uint8Array(32).fill(0x80),
    s = new Uint8Array(32).fill(1);
  s[0] = 0;
  const cru = new Uint8Array([...r, ...s]);
  assert.deepEqual(derPraCru(cruPraDer(cru)), cru);
  assert.equal(derPraCru(new Uint8Array([0x30, 2, 0, 0])), null);
});

test('eventos repetidos na lista contam uma vez só', () => {
  assert.equal(
    limpaEventos([
      { code: 'a', me: 'b' },
      { code: 'a', me: 'c' },
    ]).length,
    1,
  );
});
