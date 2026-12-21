// quem eu sou num evento que eu ainda não abri: a pessoa que eu já sou noutro evento da turma (o mesmo id), ou o nome
// que este aparelho mais usou. Com certeza entra sozinho; sem certeza o aparelho pergunta; dois palpites, nenhum
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const { palpite, poe } = doApp(
  ['DONO_CERTO', 'buscaNome', 'temMe', 'dono', 'palpite'],
  `let state = null, me = null, meusIds = new Set(), donoMemo = null, eventos = [];
   const device = () => ({}), meusEventos = () => eventos;
   const poe = (s, ids, evs) => { state = s; meusIds = new Set(ids); eventos = evs; donoMemo = null; };`,
  ['poe'],
);
const pessoa = (id, name) => ({ id, name, at: 1 });
const SHOW = { people: [pessoa('lia', 'Lia'), pessoa('mengla', 'Mengla'), pessoa('caio', 'Caio')], expenses: [] };
/** um evento meu com outra turma: o nome é o mesmo, a pessoa (o id) não */
const fui = (nome, i) => ({ me: 'velho' + i, snap: { people: [pessoa('velho' + i, nome)] } });
const quem = (ids, evs) => {
  poe(SHOW, ids, evs);
  const p = palpite();
  return p && [p.p.name, p.certo];
};

test('sem a turma, quem eu fui em dois eventos já sou eu; num só, o aparelho pergunta', () => {
  assert.deepEqual(quem([], [fui('Lia', 1), fui('lía', 2)]), ['Lia', true]);
  assert.deepEqual(quem([], [fui('Lia', 1)]), ['Lia', false]);
  assert.equal(quem([], [fui('Lia', 1), fui('Mengla', 2)]), null, 'empate não tem dono');
  assert.equal(quem([], [fui('Bia', 1), fui('Bia', 2)]), null, 'o dono não está na turma');
});

test('a pessoa que eu já sou na turma de outro evento é certeza; sendo duas, o aparelho pergunta', () => {
  assert.deepEqual(quem(['lia'], [fui('Mengla', 1), fui('Mengla', 2)]), ['Lia', true]);
  assert.equal(quem(['lia', 'mengla'], [fui('Lia', 1), fui('Lia', 2)]), null);
});
