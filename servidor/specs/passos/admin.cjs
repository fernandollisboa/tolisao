const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('node:assert/strict');
const { PUSH, DIA, contaDeServicoJson } = require('./_mundo.cjs');

const CHAVE = 'uma-chave-comprida-de-verdade-123';
/** o dia (AAAA-MM-DD) de São Paulo, `n` dias antes de agora: o dia das visitas */
const diaBR = (n) => new Date(Date.now() - 3 * 3600 * 1000 - n * DIA).toISOString().slice(0, 10);

Given('que o painel do dono está ligado', async function () {
  this.env.VISITAS_SA = await contaDeServicoJson();
  this.env.VISITAS_CHAVE = CHAVE;
});
Given('que o site teve {int} visitas ontem e {int} hoje', function (ontem, hoje) {
  this.banco = { [diaBR(1)]: ontem, [diaBR(0)]: hoje };
});
Given('que um aparelho guardou na digital o evento {string}', function (code) {
  this.env.KV.poe('digital:p1', JSON.stringify({ eventos: [{ code, me: 'eu' }] }));
});

// ---------- entrar no painel ----------
When('eu entro no painel com a chave certa', async function () {
  await this.pede('/admin', { corpo: { chave: CHAVE } });
});
When('eu entro no painel com a chave {string}', async function (chave) {
  await this.pede('/admin', { corpo: { chave } });
});
Then('o painel mostra {int} visitas hoje e {int} na semana', function (hoje, semana) {
  const { resumo } = this.resposta.corpo;
  assert.deepEqual({ hoje: resumo.hoje, semana: resumo.semana }, { hoje, semana });
});
Then('os códigos recuperáveis são {string}', function (codigos) {
  assert.deepEqual(this.resposta.corpo.codigos, codigos.split(', '));
});
Then('o painel não abre', function () {
  assert.equal(this.resposta.corpo.resumo, undefined);
  assert.equal(this.resposta.corpo.token, undefined);
});

// ---------- o botão de testar o aviso ----------
When('eu testo o aviso no aparelho {int}', async function (n) {
  await this.pede('/admin', { corpo: { chave: CHAVE, teste: { endpoint: `${PUSH}${n}` } } });
});
Then(/^o teste diz que no "(.+)" (?:a|o) (\w+): "(.+)"$/, function (evento, pessoa, diz) {
  assert.deepEqual(this.resposta.corpo.eventos, [{ evento, pessoa, cron: diz }]);
});
Then('o teste diz que o aparelho não está inscrito em evento nenhum', function () {
  assert.equal(this.resposta.corpo.inscricoes, 0);
  assert.deepEqual(this.resposta.corpo.eventos, []);
});
