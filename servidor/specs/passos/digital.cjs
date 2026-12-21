// o celular com digital é a passkey de mentira do test/_mundo.cjs, que assina como o celular assinaria
const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('node:assert/strict');
const { celular } = require('./_mundo.cjs');

/** a tabela de eventos como a API guarda: "eu" vazio é ninguém @param {import('@cucumber/cucumber').DataTable} t */
const eventos = (t) => t.hashes().map((l) => ({ code: l['código'], me: l.eu || null }));
const desafio = async (mundo) => (await mundo.pede('/digital/desafio', { corpo: {} })).corpo.desafio;

Given('que meu celular tem uma digital', async function () {
  this.celular = await celular();
});
Given('que a digital guardou os eventos:', async function (tabela) {
  const r = await this.pede('/digital/guarda', {
    corpo: { ...(await this.celular.cria(await desafio(this))), eventos: eventos(tabela) },
  });
  assert.equal(r.status, 201, r.texto);
});
When('eu entro com a digital', async function () {
  await this.pede('/digital/entra', { corpo: await this.celular.assina(await desafio(this)) });
});
When('outro celular tenta entrar com a minha digital', async function () {
  const outro = await celular();
  await this.pede('/digital/entra', { corpo: { ...(await outro.assina(await desafio(this))), id: this.celular.id } });
});
When('eu guardo de novo, já com a digital cadastrada, os eventos:', async function (tabela) {
  await this.pede('/digital/guarda', {
    corpo: { ...(await this.celular.assina(await desafio(this))), eventos: eventos(tabela) },
  });
});

Then('voltam os eventos:', function (tabela) {
  assert.deepEqual(this.resposta.corpo?.eventos, eventos(tabela), this.resposta.texto);
});
Then('nenhum evento volta', function () {
  assert.equal(this.resposta.corpo?.eventos, undefined, this.resposta.texto);
});
