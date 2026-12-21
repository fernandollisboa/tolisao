// o painel do dono por dentro: o token da conta de serviço, a janela de leitura, CORS e cache, os secrets, o
// endereço velho, o resumo das visitas e o teste do aviso sem gravar. O que o dono vê está em
// specs/features/admin.feature.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import m from './_mundo.cjs';
import { resumo } from '../src/visitas.js';

const { Mundo, PUSH, eventoParado, contaDeServicoJson } = m;
const CHAVE = 'uma-chave-comprida-de-verdade-123';
const ERRADA = 'quase-a-chave-mas-nao';

const novo = async (t) => {
  const w = await new Mundo().liga();
  w.env.VISITAS_SA = await contaDeServicoJson();
  w.env.VISITAS_CHAVE = CHAVE;
  t.after(() => w.desliga());
  return w;
};
const entra = (w, chave = CHAVE, extra = {}) => w.pede('/admin', { corpo: { chave, ...extra } });

test('com a chave certa: o resumo, o token, os códigos, sem cache, e a leitura só da janela com o token', async (t) => {
  const w = await novo(t);
  w.banco = { '2026-11-06': 4, '2026-11-07': 2 };
  w.env.KV.poe('digital:p1', JSON.stringify({ eventos: [{ code: 'aspirador-k7f3q9', me: 'eu' }] }));
  w.env.KV.poe('digital:p2', 'lixo');
  w.env.KV.poe('digital:p3', JSON.stringify({ eventos: [{ code: 'x'.repeat(200) }] }));
  w.env.KV.poe('outra:coisa', '{}');
  const r = await entra(w);
  assert.equal(r.status, 200);
  assert.equal(r.corpo.resumo.ultimos.length, 15);
  assert.equal(r.corpo.banco, 'https://banco.exemplo.com');
  assert.equal(r.corpo.token, 'tok-google');
  assert.deepEqual(r.corpo.codigos, ['aspirador-k7f3q9']);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://tolisa.com.br');
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  const pedido = w.pedidos.find((p) => p.url.startsWith('https://oauth2.googleapis.com/token'));
  assert.equal(new URLSearchParams(pedido.init.body).get('assertion').split('.').length, 3); // JWT RS256
  const lida = new URL(w.pedidos.find((p) => p.url.includes('/visitas.json')).url);
  assert.equal(lida.searchParams.get('orderBy'), '"$key"');
  assert.match(lida.searchParams.get('startAt'), /^"\d{4}-\d{2}-\d{2}"$/);
  assert.match(lida.searchParams.get('endAt'), /^"\d{4}-\d{2}-\d{2}"$/);
  assert.equal(lida.searchParams.get('access_token'), 'tok-google');
});

test('chave errada leva 403 e não pede nada pra fora', async (t) => {
  const w = await novo(t);
  const r = await entra(w, ERRADA);
  assert.deepEqual({ status: r.status, corpo: r.corpo }, { status: 403, corpo: { erro: 'chave errada' } });
  assert.equal(w.pedidos.length, 0);
});

test('sem os secrets certos o painel responde 503 e diz o que falta', async (t) => {
  for (const [secret, valor, diz] of [
    ['VISITAS_CHAVE', '', 'falta o VISITAS_CHAVE'],
    ['VISITAS_CHAVE', 'curta', 'tem 5 letras'],
    ['VISITAS_SA', '', 'falta o VISITAS_SA'],
    ['VISITAS_SA', 'não é json', 'não é um JSON'],
    ['VISITAS_SA', '{"type":"service_account"}', 'não tem client_email'],
  ]) {
    const w = await novo(t);
    w.env[secret] = valor;
    const r = await entra(w);
    assert.equal(r.status, 503, diz);
    assert.ok(r.corpo.erro.includes(diz), r.corpo.erro);
  }
});

test('o token do Google é reaproveitado entre as entradas no painel', async (t) => {
  const w = await novo(t);
  await entra(w);
  await entra(w);
  assert.equal(w.pedidos.filter((p) => p.url.startsWith('https://oauth2')).length, 1);
});

test('o endereço velho /visitas manda pro painel no site', async (t) => {
  const w = await novo(t);
  const r = await w.api.fetch(new Request('https://tolisa-api.exemplo.workers.dev/visitas'), w.env);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('Location'), 'https://tolisa.com.br/admin/');
});

test('o resumo é dos últimos 15 dias: semana, a anterior e o melhor dia, sem o lixo de fora da janela', () => {
  const banco = {
    '2026-11-07': 3,
    '2026-11-01': 5,
    '2026-10-30': 2,
    '2026-10-24': 7,
    '2026-10-23': 9,
    '2000-01-01': 999,
    '2026-11-02': -4,
    '2026-11-03': 'x',
  };
  const r = resumo(banco, Date.parse('2026-11-07T15:00:00Z'));
  assert.deepEqual(
    { hoje: r.hoje, ontem: r.ontem, semana: r.semana, semanaAntes: r.semanaAntes, quinzena: r.quinzena },
    { hoje: 3, ontem: 0, semana: 8, semanaAntes: 2, quinzena: 17 },
  );
  assert.deepEqual(r.melhor, { dia: '2026-10-24', n: 7 });
  assert.equal(r.ultimos.length, 15);
  assert.deepEqual(r.ultimos[0], { dia: '2026-11-07', n: 3 });
  assert.deepEqual(r.ultimos[14], { dia: '2026-10-24', n: 7 });
});

test('o dia vira à meia-noite de São Paulo, não de Greenwich', () => {
  assert.equal(resumo({ '2026-11-06': 1, '2026-11-07': 9 }, Date.parse('2026-11-07T02:00:00Z')).hoje, 1);
  assert.equal(resumo(null, Date.parse('2026-11-07T02:00:00Z')).quinzena, 0);
});

test('o teste do aviso não grava nada: não gasta a marca do lembrete', async (t) => {
  const w = await novo(t);
  w.sala = eventoParado(w.agora, 30, 8);
  await w.inscreve('ana', 1);
  const antes = w.env.KV.gravacoes;
  const r = await entra(w, CHAVE, { teste: { endpoint: `${PUSH}1` } });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.push, 201);
  assert.equal(w.env.KV.gravacoes, antes);
  assert.equal(await w.cron(), 1); // o lembrete de verdade ainda sai
});

test('o teste do aviso com a chave errada leva 403 e não manda nada', async (t) => {
  const w = await novo(t);
  await w.inscreve('ana', 1);
  const r = await entra(w, ERRADA, { teste: { endpoint: `${PUSH}1` } });
  assert.deepEqual({ status: r.status, corpo: r.corpo }, { status: 403, corpo: { erro: 'chave errada' } });
  assert.equal(w.enviados.length, 0);
});

test('o teste do aviso com endereço torto leva 400; o que o serviço diz que morreu sai do KV', async (t) => {
  const w = await novo(t);
  for (const endpoint of ['http://push.exemplo.com/1', 'não é url', 42])
    assert.equal((await entra(w, CHAVE, { teste: { endpoint } })).status, 400, String(endpoint));
  await w.inscreve('ana', 1);
  w.statusPush = 410;
  const r = await entra(w, CHAVE, { teste: { endpoint: `${PUSH}1` } });
  assert.equal(r.corpo.push, 410);
  assert.deepEqual(await w.aparelhos('ana'), []);
});
