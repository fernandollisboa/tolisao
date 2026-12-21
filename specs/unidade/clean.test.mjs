// o clean(): tudo que vem do banco ou do cache é de terceiros. O que ele devolve tem que caber no .validate
// das salas no database.rules.json, senão o PUT da sala inteira leva 401 e o evento trava
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp, regras } from './_recorte.mjs';
import { sorteio, sala } from './_salas.mjs';
import { createRequire } from 'node:module';

const { valida } = createRequire(import.meta.url)('../_avalia.cjs');
const app = doApp(['okId', 'apara', 'str', 'RACHA_MAX', 'clean', 'poda', 'canon', 'merge']);
const REGRA = regras().rules.rooms.$room;
const HASH = 'ab'.repeat(32);
const SALAS = 1000;

/** uma sala torta: o que um aparelho velho, um cache estragado ou alguém de má vontade gravaria */
function torta(semente) {
  const { n, int, um } = sorteio(semente);
  const texto = () =>
    um(['', 'Ana', ' ', '😳'.repeat(int(1, 50)), 'x'.repeat(int(25, 90)), '<img onerror=x>', 7, null]);
  const id = () => um(['abc', 'a'.repeat(32), 'a'.repeat(33), 'Ana', '', 'a b', '12', 5, null, '__proto__']);
  const num = () => um([0, 12.345, -3, '10,5', '7', NaN, Infinity, null, 1e9 - 0.001, {}]);
  const varios = (f, max) => Array.from({ length: int(0, max) }, f);
  const lista = (f, max) => um([undefined, 'x', {}, varios(f, max)]);
  const s = sala(semente);
  return {
    ...s,
    v: um([2, 1, '2']),
    name: texto(),
    updatedAt: num(),
    lixo: n() < 0.5 ? 'x' : undefined,
    people: [...s.people, ...varios(() => ({ id: id(), name: texto(), at: num(), extra: 1 }), 4)],
    expenses: [
      ...s.expenses,
      ...varios(
        () => ({
          id: id(),
          desc: texto(),
          amount: num(),
          payer: id(),
          among: um([[id(), id()], [], 'ab', Array.from({ length: 101 }, (_, i) => `p${i}`), [s.people[0].id]]),
          at: num(),
          kind: um(['payment', 'gasto', undefined]),
          forgiven: um([true, 'sim', undefined]),
          by: texto(),
          byId: id(),
          shares: um([undefined, {}, { [s.people[0].id]: num() }, 'x']),
          outro: 1,
        }),
        6,
      ),
    ],
    deleted: lista(id, 5),
    gone: lista(
      () => ({ id: id(), desc: texto(), amount: num(), by: texto(), goneAt: num(), to: id(), lostTo: id() }),
      4,
    ),
  };
}

test('o que o clean() devolve, o banco aceita', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const recusado = valida(REGRA, app.clean(torta(semente)), { $room: HASH });
    assert.deepEqual(recusado, [], `torta(${semente})`);
  }
});

test('passar duas vezes no clean() dá o mesmo que uma', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const uma = app.clean(torta(semente));
    assert.equal(app.canon(app.clean(uma)), app.canon(uma), `torta(${semente})`);
  }
});

test('a sala que o app grava volta inteira do clean()', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const s = app.merge(sala(semente), sala(semente));
    assert.equal(app.canon(app.clean(s)), app.canon(s), `sala(${semente})`);
  }
});

test('o nome corta no limite do banco sem deixar meio emoji', () => {
  const c = app.clean({ name: '😳'.repeat(30), people: [{ id: 'ana', name: 'a' + '😳'.repeat(20) }] });
  assert.equal(c.name, '😳'.repeat(20));
  assert.equal(c.people[0].name, 'a' + '😳'.repeat(14));
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(c.people[0].name));
});

test('emoji começando na última letra que cabe não vira meia letra (evento 40, pessoa 30, item 60, quem anotou 30)', () => {
  // o 🎉 começa exatamente na última unidade que cabe: o slice() parava no meio do par
  const corta = (n) => 'x'.repeat(n - 1) + '🎉 e mais';
  const c = app.clean({
    name: corta(40),
    people: [{ id: 'ana', name: corta(30), at: 1 }],
    expenses: [{ id: 'a', desc: corta(60), amount: 90, payer: 'ana', among: ['ana'], at: 3, by: corta(30) }],
  });
  const meiaLetra = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/;
  for (const [campo, txt, n] of [
    ['evento', c.name, 40],
    ['pessoa', c.people[0].name, 30],
    ['item', c.expenses[0].desc, 60],
    ['quem anotou', c.expenses[0].by, 30],
  ]) {
    assert.ok(!meiaLetra.test(txt), campo);
    assert.equal(txt, 'x'.repeat(n - 1), campo);
  }
});

test('partes que não fecham o valor viram divisão igual, e gasto com mais de 100 pessoas sai', () => {
  const e = { id: 'g', amount: 10, payer: 'a', among: ['a', 'b'] };
  const c = app.clean({
    expenses: [
      { ...e, shares: { a: 600, b: 400 } },
      { ...e, id: 'h', shares: { a: 600, b: 500 } },
      { ...e, id: 'i', among: Array.from({ length: 101 }, (_, i) => `p${i}`) },
    ],
  });
  assert.deepEqual(c.expenses[0].shares, { a: 600, b: 400 });
  assert.equal(c.expenses[1].shares, undefined);
  assert.deepEqual(
    c.expenses.map((x) => x.id),
    ['g', 'h'],
  );
});
