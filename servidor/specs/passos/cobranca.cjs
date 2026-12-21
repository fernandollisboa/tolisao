const { Given, When } = require('@cucumber/cucumber');
const { eventoParado } = require('./_mundo.cjs');

Given(
  'um evento parado em que a Ana pagou R$ {int} dividido com a Bia e ninguém mexe há {int} dias',
  function (valor, dias) {
    this.sala = eventoParado(this.agora, valor, dias);
  },
);
Given('que o evento foi mexido pela última vez em {word}', function (dia) {
  this.sala.updatedAt = this.instante(dia);
});
Given('que hoje é {word}', function (dia) {
  this.agora = this.instante(dia);
  this.agoraFixo = true;
});

// a diva roda como a Cloudflare roda (o trabalho vem pelo waitUntil); com "hoje é …" escolhido, com o relógio dele
Given('que a diva já cobrou às 19h', async function () {
  await this.cron();
});
When('dá 19h', async function () {
  await this.cron();
});
