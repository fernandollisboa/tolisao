const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
require('./_mundo.cjs');

const sha256 = (t) => createHash('sha256').update(t).digest('hex');
const CODIGO = 'c0d1'.repeat(8),
  TOK = 't0k1'.repeat(8);
const dinheiro = (v) => v.toFixed(2).replace('.', ',');

// o app manda a lista do aparelho: o id do evento e quem a Lia é nele
Given('que a Lia criou o código pessoal dela, com o {string} na lista', async function (nome) {
  const sala = sha256(new URL(this.link).searchParams.get('evento')),
    evento = this.firebase.arvore.rooms[sala];
  assert.equal(evento.name, nome);
  const me = evento.people.find((p) => p.name === 'Lia').id;
  const r = await this.pede('/leitura/guarda', {
    corpo: { codigo: CODIGO, tok: TOK, eventos: [{ sala, me }], novo: true },
  });
  assert.equal(r.status, 201);
});
When('a Lia cancela o código dela', async function () {
  assert.equal((await this.pede('/leitura/apaga', { corpo: { codigo: CODIGO, tok: TOK } })).status, 200);
});
When('a Lia dá o código dela pro Claude', async function () {
  const params = { name: 'meus_eventos', arguments: { codigo: CODIGO } };
  const r = await this.pede('/mcp', { corpo: { jsonrpc: '2.0', id: 1, method: 'tools/call', params }, origem: null });
  this.mostrou = r.corpo.result;
});

Then('o Claude mostra pra Lia:', function (tabela) {
  assert.deepEqual(
    this.mostrou.structuredContent.eventos.flatMap((e) =>
      e.me_deve.map((d) => ({ evento: e.evento, 'quem me deve': d.nome, valor: dinheiro(d.valor) })),
    ),
    tabela.hashes(),
  );
});
Then(/^a soma do que devem pra Lia é ([\d,]+)$/, function (valor) {
  assert.equal(dinheiro(this.mostrou.structuredContent.me_devem), valor);
});
Then('o Claude diz que esse código não vale', function () {
  assert.match(this.mostrou.content[0].text, /^Esse código não vale/);
});
