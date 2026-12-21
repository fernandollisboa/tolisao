// a conta: saldos e quem paga quem. Ela existe em três cópias (app.js, sw.js e servidor/src/index.js) e as três
// têm que dar o mesmo acerto, senão o aviso no celular cobra um valor e a nota mostra outro
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp, doSw } from './_recorte.mjs';
import { sala } from './_salas.mjs';
import * as servidor from '../../servidor/src/index.js';

const app = doApp(
  ['MIGALHA', 'centavos', 'okId', 'apara', 'str', 'RACHA_MAX', 'clean', 'merge', 'shares', 'shareOf'].concat([
    'balances',
    'semMigalha',
    'soma',
    'settlements',
    'sharesDoPagante',
    'sharesGirando',
    'ehIgual',
  ]),
);
const sw = doSw();
const SALAS = 2000;

/** a sala como fica no banco: o app só grava o que passou pelo merge() */
const noBanco = (s) => app.merge(s, s);
const acertoDoApp = (s) => app.settlements(app.balances(s)).map(({ from, to, cents }) => [from, to, cents]);

test('as três cópias da conta dão o mesmo acerto', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const s = noBanco(sala(semente)),
      esperado = acertoDoApp(s);
    assert.deepEqual(
      sw.acerto(s).map(({ from, to, c }) => [from, to, c]),
      esperado,
      `sw.js, sala(${semente})`,
    );
    assert.deepEqual(
      servidor.acerto(s).map(({ de, pra, c }) => [de, pra, c]),
      esperado,
      `servidor, sala(${semente})`,
    );
  }
});

test('os saldos somam zero e ninguém fica com migalha de mais', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const b = app.balances(noBanco(sala(semente)));
    assert.equal(
      Object.values(b).reduce((a, v) => a + v, 0),
      0,
      `sala(${semente})`,
    );
  }
});

test('pagar o acerto deixa todo mundo quite, em no máximo n−1 pix', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const b = app.balances(noBanco(sala(semente))),
      t = app.settlements({ ...b });
    for (const { from, to, cents } of t) {
      assert.ok(cents > 0 && from !== to, `sala(${semente}): ${from} → ${to} ${cents}`);
      b[from] += cents;
      b[to] -= cents;
    }
    assert.ok(
      Object.values(b).every((v) => v === 0),
      `sala(${semente}) não zerou: ${JSON.stringify(b)}`,
    );
    assert.ok(t.length <= Math.max(0, Object.keys(b).length - 1), `sala(${semente}): ${t.length} pix`);
  }
});

test('R$ 100,00 entre três: quem pagou fica com o centavo que sobra', () => {
  assert.deepEqual(app.sharesDoPagante(10000, ['a', 'b', 'c'], 'a'), { a: 3332, b: 3334, c: 3334 });
  // quem pagou fora da divisão: não dá, e o sharesGirando() gira o centavo pela posição do gasto
  assert.equal(app.sharesDoPagante(10000, ['a', 'b', 'c'], 'z'), null);
  assert.deepEqual(app.sharesGirando(10000, ['a', 'b', 'c'], 1, 'z'), { a: 3333, b: 3334, c: 3333 });
  assert.ok(app.ehIgual({ amount: 100, among: ['a', 'b', 'c'], payer: 'a', shares: { a: 3332, b: 3334, c: 3334 } }));
  assert.ok(!app.ehIgual({ amount: 100, among: ['a', 'b', 'c'], payer: 'a', shares: { a: 5000, b: 2500, c: 2500 } }));
});

test('até 2 centavos ninguém cobra, e o que sobra vai pro maior saldo do mesmo lado', () => {
  assert.deepEqual(app.semMigalha({ a: 2, b: -2 }), { a: 0, b: 0 });
  assert.deepEqual(app.semMigalha({ a: 1000, b: 2, c: -1001, d: -1 }), { a: 1000, b: 0, c: -1000, d: 0 });
  assert.equal(app.MIGALHA, 2);
});

test('o mêsversário da dívida: 15 dias, depois todo mês, e o 31 vira o último dia do mês curto', () => {
  const dia = (s) => Date.parse(`${s}T15:00:00Z`); // meio-dia em Brasília
  const casos = [
    ['2026-01-10', '2026-01-24', null],
    ['2026-01-10', '2026-01-25', { dia: Date.UTC(2026, 0, 25), meses: 0 }],
    ['2026-01-10', '2026-02-09', { dia: Date.UTC(2026, 0, 25), meses: 0 }],
    ['2026-01-10', '2026-02-10', { dia: Date.UTC(2026, 1, 10), meses: 1 }],
    ['2026-01-31', '2026-02-28', { dia: Date.UTC(2026, 1, 28), meses: 1 }],
    ['2026-01-31', '2026-03-30', { dia: Date.UTC(2026, 1, 28), meses: 1 }],
    ['2026-01-31', '2026-03-31', { dia: Date.UTC(2026, 2, 31), meses: 2 }],
  ];
  for (const [de, hoje, esperado] of casos) {
    assert.deepEqual(servidor.ultimoNiver(dia(de), dia(hoje)), esperado, `${de} → ${hoje}, servidor`);
    assert.deepEqual(sw.ultimoNiver(dia(de), dia(hoje)), esperado, `${de} → ${hoje}, sw.js`);
  }
  // a virada do dia é a de Brasília: 1h da manhã UTC ainda é o dia anterior lá
  const a = Date.parse('2026-01-10T15:00:00Z');
  assert.equal(servidor.ultimoNiver(a, Date.parse('2026-01-25T01:00:00Z')), null);
  assert.equal(sw.ultimoNiver(a, Date.parse('2026-01-25T01:00:00Z')), null);
});
