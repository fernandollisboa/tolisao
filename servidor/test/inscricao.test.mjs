// a inscrição no aviso por dentro: CORS, pedido torto, corpo, rotas, o tok guardado e a cota do KV.
// O que a pessoa sente (o 6º aparelho derruba o mais velho, ninguém de fora liga o aviso dela) está em
// specs/features/inscricao.feature.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import m from './_mundo.cjs';
import { origemOk } from '../src/index.js';

const { Mundo, SALA, PUSH, OUTRO_TOK, tokDe, sub } = m;
const novo = async (t) => {
  const w = await new Mundo().liga();
  t.after(() => w.desliga());
  return w;
};

test('origemOk: o site e o localhost passam, o resto não', () => {
  for (const o of ['https://tolisa.com.br', 'http://localhost:8000', 'http://localhost', 'http://127.0.0.1:5500'])
    assert.ok(origemOk(o), o);
  for (const o of [
    'https://tolisa.com.br.mal.com',
    'http://tolisa.com.br',
    'https://mal.com',
    'http://localhost.mal.com',
    'https://localhost:8000',
    null,
    '',
  ])
    assert.ok(!origemOk(o), String(o));
});

test('CORS: o site e o localhost são liberados, e o OPTIONS diz que aceita POST', async (t) => {
  const w = await novo(t);
  let r = await w.pede('/chave', { metodo: 'GET', origem: 'https://tolisa.com.br' });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://tolisa.com.br');
  r = await w.pede('/chave', { metodo: 'OPTIONS', origem: 'http://localhost:8000' });
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'http://localhost:8000');
  assert.match(r.headers.get('Access-Control-Allow-Methods'), /POST/);
});

test('outro site leva 403 sem nenhuma origem liberada', async (t) => {
  const w = await novo(t);
  for (const origem of ['https://tolisa.com.br.mal.com', 'http://tolisa.com.br', 'https://mal.com']) {
    const r = await w.pede('/chave', { metodo: 'GET', origem });
    assert.equal(r.status, 403, origem);
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), null, origem);
  }
});

test('a chave pública sai até sem Origin (curl, o teste de fumaça do servidor.yml)', async (t) => {
  const w = await novo(t);
  const r = await w.pede('/chave', { metodo: 'GET', origem: null });
  assert.deepEqual(r.corpo, { chave: w.env.VAPID_PUBLIC });
});

test('pedido de inscrição torto leva 400 e não grava nada', async (t) => {
  const bom = { sala: SALA, pessoa: 'ana', tok: tokDe('ana'), sub: sub(1) };
  const tortos = {
    'sala curta': { ...bom, sala: 'curta' },
    'pessoa com !': { ...bom, pessoa: 'Ana!' },
    'tok curto': { ...bom, tok: 'curto' },
    'push sem https': { ...bom, sub: { ...sub(1), endpoint: 'http://push.exemplo.com/x' } },
    'push sem as chaves': { ...bom, sub: { endpoint: `${PUSH}1` } },
    'chave do push que não é base64': { ...bom, sub: { ...sub(1), keys: { p256dh: 'a b', auth: 'xyz' } } },
    'endpoint que não é URL': { ...bom, sub: { ...sub(1), endpoint: 'não é url' } },
  };
  for (const [caso, corpo] of Object.entries(tortos)) {
    const w = await novo(t);
    assert.equal((await w.pede('/inscreve', { corpo })).status, 400, caso);
    assert.equal(w.env.KV.m.size, 0, caso);
  }
});

test('texto que não é JSON, lista e corpo gigante levam 400', async (t) => {
  const w = await novo(t);
  for (const corpo of ['não é json', '[]', 'null', { sala: SALA, lixo: 'x'.repeat(5000) }])
    assert.equal((await w.pede('/inscreve', { corpo })).status, 400, JSON.stringify(corpo).slice(0, 30));
  assert.equal(w.env.KV.m.size, 0);
});

test('rotas: id de aviso torto 400, método errado 405, rota que não existe 404', async (t) => {
  const w = await novo(t);
  assert.equal((await w.pede('/avisa', { corpo: { sala: SALA, id: '../x' } })).status, 400);
  assert.equal((await w.pede('/inscreve', { metodo: 'GET' })).status, 405);
  assert.equal((await w.pede('/nada', { corpo: {} })).status, 404);
});

test('o primeiro tok manda: 201, 201, e outro tok leva 403', async (t) => {
  const w = await novo(t);
  assert.equal((await w.inscreve('ana', 1)).status, 201);
  assert.equal((await w.inscreve('ana', 2)).status, 201);
  assert.equal((await w.inscreve('ana', 3, OUTRO_TOK)).status, 403);
  assert.deepEqual(await w.aparelhos('ana'), [1, 2]);
});

test('o tok só fica guardado como sha-256', async (t) => {
  const w = await novo(t);
  await w.inscreve('ana', 1);
  const tok = tokDe('ana');
  assert.ok(![...w.env.KV.m.values()].some((x) => x.v.includes(tok)));
  const h = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tok))).toString('hex');
  assert.equal(await w.env.KV.get(`tok:${SALA}:ana`), h);
});

test('inscrever de novo o mesmo aparelho responde 200 e não gasta gravação', async (t) => {
  const w = await novo(t);
  await w.inscreve('ana', 1);
  const antes = w.env.KV.gravacoes;
  assert.equal((await w.inscreve('ana', 1)).status, 200);
  assert.equal(w.env.KV.gravacoes, antes);
});

test('sair: outro tok leva 403, o tok de quem inscreveu leva 200 e apaga', async (t) => {
  const w = await novo(t);
  await w.inscreve('ana', 1);
  const sai = (tok) => w.pede('/desinscreve', { corpo: { sala: SALA, pessoa: 'ana', endpoint: `${PUSH}1`, tok } });
  assert.equal((await sai(OUTRO_TOK)).status, 403);
  assert.deepEqual(await w.aparelhos('ana'), [1]);
  assert.equal((await sai(tokDe('ana'))).status, 200);
  assert.deepEqual(await w.aparelhos('ana'), []);
});

test('sair sem ter tok guardado não grava o tok de ninguém', async (t) => {
  const w = await novo(t);
  const r = await w.pede('/desinscreve', {
    corpo: { sala: SALA, pessoa: 'ana', endpoint: `${PUSH}1`, tok: tokDe('ana') },
  });
  assert.equal(r.status, 403);
  assert.equal(w.env.KV.m.size, 0);
});
