const { Given, When, Then } = require('@cucumber/cucumber');
const assert = require('node:assert/strict');
const { SALA, PUSH, OUTRO_TOK, pessoaId, tokDe } = require('./_mundo.cjs');

Given('a API no ar', function () {}); // o Before já subiu ela: o passo só deixa a feature dizer isso

// ---------- inscrever e sair ----------
When(/^(?:a|o) (\w+) se inscreve com o aparelho (\d+)$/, async function (nome, n) {
  await this.inscreve(pessoaId(nome), +n);
});
Given(/^que (?:a|o) (\w+) se inscreveu com o aparelho (\d+)$/, async function (nome, n) {
  await this.inscreve(pessoaId(nome), +n);
});
When(/^(?:a|o) (\w+) se inscreve com os aparelhos de (\d+) a (\d+)$/, async function (nome, de, ate) {
  for (let n = +de; n <= +ate; n++) await this.inscreve(pessoaId(nome), n);
});
When(/^alguém sem o segredo d[ao] (\w+) tenta inscrever o aparelho (\d+) no aviso del[ae]$/, async function (nome, n) {
  await this.inscreve(pessoaId(nome), +n, OUTRO_TOK);
});
/** sair do aviso: com o segredo de quem inscreveu, ou com outro */
const sai = (mundo, nome, n, tok) =>
  mundo.pede('/desinscreve', { corpo: { sala: SALA, pessoa: pessoaId(nome), endpoint: `${PUSH}${n}`, tok } });
When(/^alguém sem o segredo d[ao] (\w+) tenta tirar o aparelho (\d+) do aviso del[ae]$/, async function (nome, n) {
  await sai(this, nome, n, OUTRO_TOK);
});
When(/^(?:a|o) (\w+) tira o aparelho (\d+) do aviso$/, async function (nome, n) {
  await sai(this, nome, n, tokDe(pessoaId(nome)));
});

// ---------- pra onde o aviso da pessoa vai: um pagamento pra ela, agora, e quem recebe o push ----------
/** "1 e 2", "de 3 a 7", "1", "nenhum" → os números dos aparelhos */
function lista(t) {
  const de = t.match(/^de (\d+) a (\d+)$/);
  if (de) return Array.from({ length: de[2] - de[1] + 1 }, (_, i) => +de[1] + i);
  return t === 'nenhum' ? [] : t.split(/\s*,\s*|\s+e\s+/).map(Number);
}
async function avisoDe(mundo, nome) {
  const id = pessoaId(nome),
    pg = `pgteste${(mundo.testes = (mundo.testes || 0) + 1)}`; // cada pagamento avisa uma vez só
  mundo.sala = {
    name: 'churras',
    updatedAt: mundo.agora,
    people: [
      { id, name: nome },
      { id: 'zeca', name: 'Zeca' },
    ],
    expenses: [{ id: pg, kind: 'payment', amount: 1, payer: 'zeca', among: [id], byId: 'zeca', at: mundo.agora }],
  };
  mundo.enviados = [];
  await mundo.pede('/avisa', { corpo: { sala: SALA, id: pg } });
  return mundo.avisados();
}
Then(/^o aviso d[ao] (\w+) chega (?:nos aparelhos|no aparelho) (.+)$/, async function (nome, t) {
  assert.deepEqual(await avisoDe(this, nome), lista(t));
});
Then(/^o aviso d[ao] (\w+) não chega em aparelho nenhum$/, async function (nome) {
  assert.deepEqual(await avisoDe(this, nome), []);
});
