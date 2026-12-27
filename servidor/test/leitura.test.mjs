// o código pessoal por dentro: quem pode trocar a lista e cancelar, o que fica (e o que não fica) guardado, o freio, o
// prazo, os eventos que sumiram ou não responderam e as duas portas (o endereço e o MCP) dizendo a mesma coisa.
// O que a pessoa sente está em specs/features/codigo.feature
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import m from './_mundo.cjs';
import { MAX_EVENTOS } from '../src/leitura.js';

const { Banco, sha256 } = createRequire(import.meta.url)('../../specs/_banco.cjs');
const { Mundo } = m;
const CODIGO = 'c0d1'.repeat(8);
const TOK = 't0k1'.repeat(8);
const OUTRO = 'x9y8'.repeat(8);
const PRAIA = sha256('praia-k7f3q9'),
  BAR = sha256('bar-a1b2c3');
const gente = (...nomes) => nomes.map((name, i) => ({ id: name.toLowerCase(), name, at: i + 1 }));
const gasto = (id, amount, payer, among) => ({ id, desc: id, amount, payer, among, at: 1000 });

/** a API com o banco falso, a Lia em dois eventos (na praia devem pra ela, no bar ela deve) e o código já criado */
const novo = async (t, { criado = true } = {}) => {
  const w = await new Mundo().liga();
  t.after(() => w.desliga());
  w.firebase = new Banco();
  const { rooms } = (w.arvore = w.firebase.arvore);
  rooms[PRAIA] = {
    v: 2,
    name: 'praia',
    updatedAt: 2000,
    people: gente('Lia', 'Ana', 'Bia'),
    expenses: [gasto('casa', 100, 'lia', ['lia', 'ana', 'bia'])],
  };
  rooms[BAR] = {
    v: 2,
    name: 'bar',
    updatedAt: 3000,
    people: gente('Lia', 'Ana'),
    expenses: [gasto('chopp', 20.1, 'ana', ['lia', 'ana'])],
  };
  w.lista = [
    { sala: PRAIA, me: 'lia' },
    { sala: BAR, me: 'lia' },
  ];
  w.guarda = (corpo = {}) =>
    w.pede('/leitura/guarda', { corpo: { codigo: CODIGO, tok: TOK, eventos: w.lista, ...corpo } });
  w.apaga = (corpo = {}) => w.pede('/leitura/apaga', { corpo: { codigo: CODIGO, tok: TOK, ...corpo } });
  w.le = async (codigo = CODIGO, { query = false, origem, metodo = 'GET' } = {}) => {
    const r = await w.api.fetch(
      new Request(`https://api.exemplo.com/meus-eventos${query ? `?codigo=${codigo}` : ''}`, {
        method: metodo,
        headers: { ...(query ? {} : { Authorization: `Bearer ${codigo}` }), ...(origem ? { Origin: origem } : {}) },
      }),
      w.env,
    );
    const texto = await r.text();
    return { status: r.status, headers: r.headers, texto, corpo: texto ? JSON.parse(texto) : null };
  };
  if (criado) assert.equal((await w.guarda({ novo: true })).status, 201);
  return w;
};

test('a leitura traz cada evento com o meu saldo, quem me deve e a quem eu devo, do último mexido pro mais velho', async (t) => {
  const w = await novo(t);
  const r = await w.le();
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo, {
    me_devem: 66.66,
    eu_devo: 10.05,
    eventos: [
      {
        evento: 'bar',
        eu_sou: 'Lia',
        saldo: -10.05,
        me_deve: [],
        eu_devo_a: [{ nome: 'Ana', valor: 10.05 }],
        ultima_mudanca: new Date(3000).toISOString(),
      },
      {
        evento: 'praia',
        eu_sou: 'Lia',
        saldo: 66.66,
        me_deve: [
          { nome: 'Ana', valor: 33.33 },
          { nome: 'Bia', valor: 33.33 },
        ],
        eu_devo_a: [],
        ultima_mudanca: new Date(2000).toISOString(),
      },
    ],
  });
});

test('a leitura não entrega link, código nem id de evento, e nunca lê o pix', async (t) => {
  const w = await novo(t);
  w.arvore.pix[PRAIA] = { ana: { key: 'ana@exemplo.com', tok: 'x' } };
  const { texto } = await w.le();
  for (const segredo of [PRAIA, BAR, 'k7f3q9', 'tolisa.com.br', 'ana@exemplo.com', CODIGO, TOK])
    assert.ok(!texto.includes(segredo), segredo);
  assert.deepEqual(w.pedidos.map((p) => p.url).filter((u) => !/\/rooms\/[0-9a-f]{64}\.json$/.test(u)), []);
});

test('renomear, anotar e sair do evento aparecem na leitura sem o app mandar nada', async (t) => {
  const w = await novo(t);
  w.arvore.rooms[PRAIA].name = 'praia do norte';
  w.arvore.rooms[PRAIA].expenses.push(gasto('gelo', 30, 'lia', ['ana']));
  w.arvore.rooms[BAR].people.shift();
  const { corpo } = await w.le();
  assert.deepEqual(
    corpo.eventos.map((e) => [e.evento, e.saldo]),
    [['praia do norte', 96.66]],
  );
  assert.deepEqual([corpo.me_devem, corpo.eu_devo], [96.66, 0]);
});

test('as duas portas dizem o mesmo: o endereço (com o código no cabeçalho ou nele) e o MCP', async (t) => {
  const w = await novo(t);
  const { corpo } = await w.le();
  assert.deepEqual((await w.le(CODIGO, { query: true })).corpo, corpo);
  const usa = async (codigo) =>
    (
      await w.pede('/mcp', {
        corpo: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'meus_eventos', arguments: { codigo } } },
        origem: null,
      })
    ).corpo.result;
  assert.deepEqual((await usa(` ${CODIGO.toUpperCase()}\n`)).structuredContent, corpo);
  const errado = await usa(OUTRO);
  assert.equal(errado.isError, true);
  assert.match(errado.content[0].text, /^Esse código não vale/);
  assert.ok(!errado.content[0].text.includes(OUTRO));
});

test('código torto, inventado ou cancelado: a mesma resposta, e o torto nem chega no KV', async (t) => {
  const w = await novo(t);
  let lidas = 0;
  const get = w.env.KV.get.bind(w.env.KV);
  w.env.KV.get = (k) => (lidas++, get(k));
  const nao = { erro: 'esse código não vale' };
  for (const c of ['', 'curto', `${CODIGO}0`, '../../x']) {
    const r = await w.le(encodeURIComponent(c), { query: true });
    assert.deepEqual([r.status, r.corpo], [404, nao], c);
  }
  assert.equal(lidas, 0);
  assert.deepEqual((await w.le(OUTRO)).corpo, nao);
  await w.apaga();
  const r = await w.le();
  assert.deepEqual([r.status, r.corpo], [404, nao]);
});

test('só quem tem o tok troca a lista ou cancela: o código sozinho só lê', async (t) => {
  const w = await novo(t);
  for (const r of [await w.guarda({ tok: OUTRO, eventos: [] }), await w.guarda({ tok: OUTRO, eventos: [], novo: true }), await w.apaga({ tok: OUTRO })])
    assert.equal(r.status, 403);
  assert.equal((await w.guarda({ tok: undefined })).status, 400);
  assert.equal((await w.le()).corpo.eventos.length, 2);
  // com o tok, o esquecido sai
  assert.equal((await w.guarda({ eventos: [w.lista[0]] })).status, 200);
  assert.deepEqual((await w.le()).corpo.eventos.map((e) => e.evento), ['praia']);
});

test('cancelado não volta: nem por um pedido atrasado do app, nem por quem tenta criar de novo', async (t) => {
  const w = await novo(t);
  assert.equal((await w.apaga()).status, 200);
  assert.equal((await w.guarda()).status, 404);
  assert.equal((await w.guarda({ novo: true })).status, 404);
  assert.equal((await w.apaga()).status, 200, 'cancelar de novo não é erro');
  assert.equal((await w.le()).status, 404);
  // e a lista não fica: só a marca do fim, por um dia
  const [{ v, ttl }] = [...w.env.KV.m.values()];
  assert.deepEqual([Object.keys(JSON.parse(v)).sort(), ttl], [['fim', 'tok'], 86400]);
});

test('cancelar o que o KV ainda não mostra também vale', async (t) => {
  const w = await novo(t, { criado: false });
  assert.equal((await w.apaga()).status, 200);
  assert.equal((await w.guarda({ novo: true })).status, 404);
});

test('sem o novo, código que não existe não nasce', async (t) => {
  const w = await novo(t, { criado: false });
  assert.equal((await w.guarda()).status, 404);
  assert.equal(w.env.KV.gravacoes, 0);
});

test('no KV não fica o código, o tok nem o link: só o hash deles e o id da sala, e some em 6 meses', async (t) => {
  const w = await novo(t);
  const [[k, { v, ttl }]] = [...w.env.KV.m];
  assert.equal(k, `leitura:${sha256(CODIGO)}`);
  assert.equal(ttl, 180 * 86400);
  assert.deepEqual(JSON.parse(v).eventos, w.lista);
  assert.equal(JSON.parse(v).tok, sha256(TOK));
  for (const segredo of [CODIGO, TOK, 'k7f3q9']) assert.ok(!(k + v).includes(segredo));
});

test('pedido torto não grava nada', async (t) => {
  const w = await novo(t, { criado: false });
  const ruins = [
    { codigo: 'curto' },
    { codigo: [CODIGO] },
    { eventos: null },
    { eventos: [{ sala: 'praia', me: 'lia' }] },
    { eventos: [{ sala: [PRAIA], me: 'lia' }] },
    { eventos: [{ sala: PRAIA, me: '../x' }] },
    { eventos: [{ sala: PRAIA }] },
    { eventos: Array.from({ length: MAX_EVENTOS + 1 }, (_, i) => ({ sala: sha256(`e${i}`), me: 'lia' })) },
  ];
  for (const c of ruins) assert.equal((await w.guarda({ novo: true, ...c })).status, 400, JSON.stringify(c).slice(0, 80));
  assert.equal(w.env.KV.gravacoes, 0);
});

test('o teto da lista cabe no pedido e nos 50 fetch do plano grátis, e repetido conta uma vez', async (t) => {
  const w = await novo(t, { criado: false });
  const cheia = Array.from({ length: MAX_EVENTOS }, (_, i) => ({ sala: sha256(`e${i}`), me: 'a'.repeat(32) }));
  assert.equal((await w.guarda({ novo: true, eventos: cheia })).corpo.eventos, MAX_EVENTOS);
  w.pedidos.length = 0;
  await w.le();
  assert.ok(w.pedidos.length === MAX_EVENTOS && MAX_EVENTOS <= 45);
  assert.equal((await w.guarda({ eventos: [w.lista[0], w.lista[0]] })).corpo.eventos, 1);
});

test('evento que não respondeu é avisado; nenhum respondeu, é erro, e não uma conta zerada', async (t) => {
  const w = await novo(t);
  const responde = w.firebase.responde.bind(w.firebase);
  w.firebase.responde = (metodo, caminho, ...resto) =>
    caminho.includes(BAR) ? { status: 503, corpo: null } : responde(metodo, caminho, ...resto);
  const erro = t.mock.method(console, 'error', () => {});
  const { corpo } = await w.le();
  assert.deepEqual([corpo.nao_consegui_ler, corpo.eventos.map((e) => e.evento)], [1, ['praia']]);
  w.bancoFora = true;
  assert.equal((await w.le()).status, 502);
  assert.ok(erro.mock.calls.every((c) => !String(c.arguments).includes(CODIGO)), 'o código não vai pro registro');
});

test('evento apagado do banco some da leitura sem erro, e lista vazia é uma conta zerada', async (t) => {
  const w = await novo(t);
  delete w.arvore.rooms[PRAIA];
  assert.deepEqual((await w.le()).corpo.eventos.map((e) => e.evento), ['bar']);
  await w.guarda({ eventos: [] });
  assert.deepEqual((await w.le()).corpo, { me_devem: 0, eu_devo: 0, eventos: [] });
});

test('o freio: por código na leitura, por aparelho na gravação, e nada se lê nem grava depois dele', async (t) => {
  const w = await novo(t);
  const chaves = [];
  w.env.FREIO = { limit: async ({ key }) => (chaves.push(key), { success: false }) };
  const antes = w.env.KV.gravacoes;
  w.pedidos.length = 0;
  assert.equal((await w.le()).status, 429);
  assert.equal((await w.guarda()).status, 429);
  assert.equal((await w.apaga()).status, 429);
  assert.deepEqual([w.pedidos.length, w.env.KV.gravacoes], [0, antes]);
  assert.equal(chaves[0], `leitura:${sha256(CODIGO)}`);
  assert.ok(chaves.slice(1).every((k) => k.startsWith('guarda:')));
});

test('o endereço abre de qualquer origem, sem cache e só com GET; guardar e cancelar, só do site', async (t) => {
  const w = await novo(t);
  const r = await w.le(CODIGO, { origem: 'https://um-widget.exemplo' });
  assert.equal(r.status, 200);
  assert.deepEqual(
    ['Access-Control-Allow-Origin', 'Cache-Control', 'Referrer-Policy', 'X-Robots-Tag'].map((c) => r.headers.get(c)),
    ['*', 'no-store', 'no-referrer', 'noindex'],
  );
  const pre = await w.le(CODIGO, { origem: 'null', metodo: 'OPTIONS' });
  assert.deepEqual([pre.status, pre.headers.get('Access-Control-Allow-Headers')], [204, 'Authorization']);
  assert.equal((await w.le(CODIGO, { metodo: 'POST' })).status, 405);
  for (const rota of ['/leitura/guarda', '/leitura/apaga'])
    assert.equal((await w.pede(rota, { corpo: { codigo: CODIGO, tok: TOK }, origem: 'https://um-widget.exemplo' })).status, 403);
});
