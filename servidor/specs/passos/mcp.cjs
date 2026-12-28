const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('node:assert/strict');
require('./_mundo.cjs');
// quem grava precisa do banco falso do site, com as regras de verdade
const { Banco, sha256 } = require('../../../specs/_banco.cjs');

/** "Ana, Bia e Caio" → ["Ana", "Bia", "Caio"] @param {string} t */
const nomes = (t) => t.split(/\s*,\s*|\s+e\s+/).filter(Boolean);

/** o que o Claude faz por baixo quando a pessoa pede: chama a ferramenta e guarda o que voltou */
async function claude(mundo, name, args) {
  mundo.firebase ||= new Banco();
  const r = await mundo.pede('/mcp', {
    corpo: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    origem: null,
  });
  const { isError, content, structuredContent } = r.corpo.result;
  return (mundo.disse = { recado: isError ? content[0].text : null, ...structuredContent });
}
const cria = async (mundo, nome, gente) =>
  (mundo.link = (await claude(mundo, 'criar_evento', { nome, pessoas: nomes(gente) })).link);
const anota = (mundo, valor, descricao, quem) =>
  claude(mundo, 'anotar_gasto', (mundo.pedido = { evento: mundo.link, valor: +valor, descricao, quem_pagou: quem }));

Given(/^o evento "(.+)" do Claude com (.+)$/, function (nome, gente) {
  return cria(this, nome, gente);
});
When(/^eu peço pro Claude criar o evento "(.+)" com (.+)$/, function (nome, gente) {
  return cria(this, nome, gente);
});
When(
  /^(?:que )?eu (?:peço|pedi) pro Claude anotar (\d+) de "(.+)" que [ao] (\S+) pagou$/,
  function (valor, desc, quem) {
    return anota(this, valor, desc, quem);
  },
);
Given(
  /^que a (\S+), a (\S+) e o (\S+) ligaram o aviso do evento, nos aparelhos (\d+), (\d+) e (\d+)$/,
  async function (a, b, c, na, nb, nc) {
    const sala = sha256(new URL(this.link).searchParams.get('evento')),
      { people } = this.firebase.arvore.rooms[sala];
    for (const [nome, n] of [
      [a, na],
      [b, nb],
      [c, nc],
    ])
      await this.inscreve(people.find((p) => p.name === nome).id, +n, undefined, sala);
  },
);
When(
  /^[ao] (\S+) pede pro Claude anotar (\d+) de "(.+)" que [ao] (\S+) pagou$/,
  function (quem_anota, valor, descricao, quem_pagou) {
    return claude(this, 'anotar_gasto', { evento: this.link, valor: +valor, descricao, quem_pagou, quem_anota });
  },
);
When('eu confirmo que é outro gasto', function () {
  return claude(this, 'anotar_gasto', { ...this.pedido, repetido: true });
});

Then(/^o Claude me dá um link que abre o evento "(.+)" com (.+)$/, async function (nome, gente) {
  assert.match(this.link, /^https:\/\/tolisa\.com\.br\/\?evento=/);
  const r = await claude(this, 'ver_conta', { evento: this.link });
  assert.equal(r.evento, nome);
  assert.deepEqual(
    r.pessoas.map((p) => p.nome),
    nomes(gente),
  );
});
Then('o Claude me mostra que falta pagar:', async function (tabela) {
  const r = await claude(this, 'ver_conta', { evento: this.link });
  assert.deepEqual(
    r.falta_pagar.map((t) => ({ quem: t.de, 'pra quem': t.para, valor: t.valor.toFixed(2).replace('.', ',') })),
    tabela.hashes(),
  );
});
Then('o Claude me mostra que não falta pagar nada', async function () {
  assert.deepEqual((await claude(this, 'ver_conta', { evento: this.link })).falta_pagar, []);
});
Then(/^o Claude me diz que "(.+)" não está no evento, e quem está: (.+)$/, function (nome, gente) {
  assert.ok(this.disse.recado?.includes(`"${nome}"`), this.disse.recado);
  assert.ok(this.disse.recado.includes(JSON.stringify(nomes(gente))), this.disse.recado);
});
Then(/^o Claude me pergunta se não é a "(.+)" já anotada$/, function (desc) {
  assert.match(this.disse.recado, /Já tem um gasto/);
  assert.ok(this.disse.recado.includes(`"${desc}"`), this.disse.recado);
});
