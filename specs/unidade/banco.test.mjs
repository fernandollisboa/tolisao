// o banco falso dos testes (specs/_banco.cjs) roda o database.rules.json de verdade: o que o Firebase recusaria,
// ele recusa com 401. Senão regra nova que recusa o app no ar passa nos cenários e quebra em produção (#439)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const exige = createRequire(import.meta.url);
const { Banco, sha256 } = exige('../_banco.cjs');
const { podeGravar } = exige('../_avalia.cjs');
const { regras } = await import('./_recorte.mjs');
const REGRAS = regras();

const HASH = sha256('churras');
const boa = () => ({
  v: 2,
  name: 'churras',
  updatedAt: 1,
  people: [{ id: 'ana', name: 'Ana', at: 1 }, { id: 'bia', name: 'Bia' }],
  expenses: [{ id: 'g1', desc: 'carne', amount: 120, payer: 'ana', among: ['ana', 'bia'], at: 1 }],
});
const put = (b, caminho, v, cab = {}) => b.responde('PUT', `/${caminho}.json`, cab, JSON.stringify(v));
const get = (b, caminho) => b.responde('GET', `/${caminho}.json`, {}, undefined);

test('a sala dentro das regras grava e volta no GET', async () => {
  const b = new Banco();
  assert.equal((await put(b, `rooms/${HASH}`, boa())).status, 200);
  assert.equal((await get(b, `rooms/${HASH}`)).corpo.name, 'churras');
});

test('a sala fora do .validate de rooms/$room leva 401 e não grava', async () => {
  const tortas = {
    'campo a mais na sala': { ...boa(), lixo: 1 },
    'versão velha': { ...boa(), v: 1 },
    'sem updatedAt': { ...boa(), updatedAt: undefined },
    'nome de 41': { ...boa(), name: 'x'.repeat(41) },
    'pessoa sem nome': { ...boa(), people: [{ id: 'ana' }] },
    'id de pessoa torto': { ...boa(), people: [{ id: 'Ana', name: 'Ana' }] },
    'campo a mais no gasto': { ...boa(), expenses: [{ ...boa().expenses[0], lixo: 1 }] },
    'perdão sem ser pagamento': { ...boa(), expenses: [{ ...boa().expenses[0], forgiven: true }] },
  };
  for (const [nome, sala] of Object.entries(tortas)) {
    const b = new Banco();
    assert.equal((await put(b, `rooms/${HASH}`, sala)).status, 401, nome);
    assert.equal(b.arvore.rooms[HASH], undefined, nome);
  }
  const b = new Banco();
  assert.equal((await put(b, 'rooms/bailedamada', { ...boa() })).status, 401, 'sala fora do hash');
});

test('o perdão de um pagamento passa (o .validate olha o pai)', async () => {
  const pago = { id: 'p1', amount: 50, payer: 'bia', among: ['ana'], kind: 'payment', forgiven: true };
  assert.equal((await put(new Banco(), `rooms/${HASH}`, { ...boa(), expenses: [pago] })).status, 200);
});

test('apagar a sala só pede o .write', async () => {
  const b = new Banco();
  await put(b, `rooms/${HASH}`, boa());
  assert.equal((await put(b, `rooms/${HASH}`, null)).status, 200);
  assert.equal(b.arvore.rooms[HASH], undefined);
});

test('listar as salas, ler o tok do pix ou ler as visitas leva 401', async () => {
  const b = new Banco();
  b.pix(HASH, 'ana', 'ana@exemplo.com');
  assert.equal((await get(b, 'rooms')).status, 401);
  assert.equal(b.listagens, 1);
  assert.equal((await get(b, `pix/${HASH}/ana`)).status, 401);
  assert.equal((await get(b, `pix/${HASH}/ana/tok`)).status, 401);
  assert.deepEqual(await get(b, `pix/${HASH}/ana/key`), { status: 200, corpo: 'ana@exemplo.com' });
  assert.equal((await get(b, 'visitas/2026-12-21')).status, 401);
});

test('o pix só troca com o tok de quem cadastrou', async () => {
  const b = new Banco();
  b.pix(HASH, 'ana', 'ana@exemplo.com');
  assert.equal((await put(b, `pix/${HASH}/ana`, { key: 'golpe@exemplo.com', tok: 'outro' })).status, 401);
  // nem apaga: a chave vazia também precisa do tok de quem cadastrou
  assert.equal((await put(b, `pix/${HASH}/ana`, { key: '', tok: 'outro' })).status, 401);
  assert.equal((await put(b, `pix/${HASH}/ana`, { key: '', tok: 'tokdeoutroaparelho' })).status, 200);
  assert.equal((await put(b, `pix/${HASH}/ana`, { key: 'x@y.z', tok: 'meu' })).status, 200);
});

test('visitas só se soma de 1 em 1, e o .validate do dia vale pra quem grava embaixo dele', async () => {
  const b = new Banco();
  assert.equal((await put(b, 'visitas/2026-12-21', { '.sv': { increment: 1 } })).status, 204);
  assert.equal((await put(b, 'visitas/2026-12-21', { '.sv': { increment: 1 } })).status, 204);
  assert.equal(b.arvore.visitas['2026-12-21'], 2);
  assert.equal((await put(b, 'visitas/2026-12-21', { '.sv': { increment: 1000 } })).status, 401);
  assert.equal(podeGravar(REGRAS, b.arvore, ['visitas', '2026-12-21', 'x'], 1), false);
});

test('__proto__ no caminho não mexe no protótipo', async () => {
  const b = new Banco();
  assert.equal((await put(b, 'pix/__proto__/toString', null)).status, 401);
  assert.equal((await put(b, 'rooms/__proto__', null)).status, 401);
  assert.equal(typeof Object.prototype.toString, 'function');
});
