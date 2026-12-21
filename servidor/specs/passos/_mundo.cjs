// o mundo de cada cenário: a API com o KV, o Firebase, o serviço de push e o Google de mentira (test/_mundo.cjs,
// o mesmo dos testes de unidade). Cada cenário nasce com tudo zerado (o Before) e devolve o fetch de verdade no fim.
const { setWorldConstructor, Before, After, setDefaultTimeout } = require('@cucumber/cucumber');
const mundo = require('../../test/_mundo.cjs');

setDefaultTimeout(15_000);
setWorldConstructor(mundo.Mundo);
Before(async function () {
  await this.liga();
});
After(function () {
  this.desliga();
});

module.exports = mundo;
