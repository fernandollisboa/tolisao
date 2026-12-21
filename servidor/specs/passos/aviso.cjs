const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('node:assert/strict');
const { SALA, pessoaId } = require('./_mundo.cjs');

// ---------- o evento que o Firebase de mentira devolve ----------
/** "Ana, Bia e Caio" → ["Ana", "Bia", "Caio"] @param {string} t */
const nomes = (t) => t.split(/\s*,\s*|\s+e\s+/).filter(Boolean);
const gente = (ns) => ns.map((n) => ({ id: pessoaId(n), name: n }));

Given(/^o evento com (.+)$/, function (t) {
  this.sala = { name: 'churras', updatedAt: this.agora - 1000, people: gente(nomes(t)), expenses: [] };
});

/** uma linha da tabela de lançamentos vira o que o Firebase guarda @param {Record<string, string>} l */
function lancamento(mundo, l) {
  const e = {
    id: l.id,
    amount: +l.valor,
    payer: pessoaId(l.pagou),
    among: nomes(l.para).map(pessoaId),
    at: mundo.instante(l.quando),
  };
  if (l.tipo === 'pagamento' || l.tipo === 'perdão') e.kind = 'payment';
  if (l.tipo === 'perdão') e.forgiven = true;
  if (l.por) {
    e.by = l.por;
    e.byId = pessoaId(l.por);
  }
  return e;
}
Given('que os lançamentos do evento são:', function (tabela) {
  for (const l of tabela.hashes()) this.sala.expenses.push(lancamento(this, l));
});
Given('que o lançamento {string} foi apagado', function (id) {
  (this.sala.deleted ||= []).push(id);
});

// ---------- o app pede o aviso ----------
When(/^o app avisa (?:de novo )?do lançamento "(.+)"$/, async function (id) {
  await this.pede('/avisa', { corpo: { sala: SALA, id } });
});

// ---------- o que chegou no serviço de push ----------
Then('o aviso vai só para o aparelho {int}', function (n) {
  assert.deepEqual(this.avisados(), [n]);
});
Then('o aviso vai para os aparelhos {int} e {int}', function (a, b) {
  assert.deepEqual(
    this.avisados(),
    [a, b].sort((x, y) => x - y),
  );
});
Then('nenhum aviso foi mandado', function () {
  assert.equal(this.enviados.length, 0);
});
Then(/^(?:foi|foram) mandados? (\d+) avisos? no total$/, function (n) {
  assert.equal(this.enviados.length, +n);
});
