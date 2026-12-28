// a conta: saldos e quem paga quem. Ela existe em três cópias (app.js, sw.js e servidor/src/index.js) e as três
// têm que dar o mesmo acerto, senão o aviso no celular cobra um valor e a nota mostra outro
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp, doSw } from './_recorte.mjs';
import { sala } from './_salas.mjs';
import festa from '../_festa.cjs';
import * as servidor from '../../servidor/src/index.js';
import { limpa, partesIguais, saldos } from '../../servidor/src/conta.js';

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
const acertoDoApp = (s) => app.settlements(app.balances(s), s).map(({ from, to, cents }) => [from, to, cents]);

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
      [...b.values()].reduce((a, v) => a + v, 0),
      0,
      `sala(${semente})`,
    );
  }
});

test('pagar o acerto deixa todo mundo quite, em no máximo n−1 pix', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const s = noBanco(sala(semente)),
      b = app.balances(s),
      t = app.settlements(new Map(b), s);
    for (const { from, to, cents } of t) {
      assert.ok(cents > 0 && from !== to, `sala(${semente}): ${from} → ${to} ${cents}`);
      b.set(from, b.get(from) + cents);
      b.set(to, b.get(to) - cents);
    }
    assert.ok(
      [...b.values()].every((v) => v === 0),
      `sala(${semente}) não zerou: ${JSON.stringify([...b])}`,
    );
    assert.ok(t.length <= Math.max(0, b.size - 1), `sala(${semente}): ${t.length} pix`);
  }
});

test('pagar só uma parte não muda quem deve pra quem (#507)', () => {
  const dupla = ([de, pra]) => `${de} → ${pra}`;
  for (let semente = 1; semente <= SALAS; semente++) {
    const s = noBanco(sala(semente)),
      turma = new Set(s.people.map((p) => p.id));
    // gasto com quem saiu da turma não fecha a soma, e o semMigalha() joga a diferença no maior saldo, que muda a cada pagamento
    if (s.expenses.some((e) => [e.payer, ...e.among].some((id) => !turma.has(id)))) continue;
    // até 3 pagamentos seguidos, cada um numa linha do acerto: metade, quase tudo ou a linha inteira
    for (let vez = 0; vez < 3; vez++) {
      const antes = acertoDoApp(s);
      if (!antes.length) break;
      const [de, pra, c] = antes[(semente + vez) % antes.length],
        paga = [Math.ceil(c / 2), Math.max(1, c - 100), c][(semente + vez) % 3];
      s.expenses.push({
        id: `pg${vez}`,
        desc: 'Pagamento',
        kind: 'payment',
        amount: paga / 100,
        payer: de,
        among: [pra],
        at: 9000 + vez,
      });
      const duplas = new Set(antes.map(dupla)),
        // a migalha que o semMigalha() passa pro maior saldo pode abrir uma linha de até 3 centavos
        nova = acertoDoApp(s).find((t) => t[2] > 3 && !duplas.has(dupla(t)));
      assert.equal(nova, undefined, `sala(${semente}), pagamento ${vez + 1}: ${de} pagou ${paga} de ${c} pra ${pra}`);
    }
  }
});

test('a Lia paga R$ 50,00 e segue devendo só pro Fernando, com as outras duplas iguais (#507)', () => {
  const { gente, gastos } = festa.bailedamada,
    id = (n) => n.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
  const s = {
    v: 2,
    name: 'bailedamada',
    updatedAt: 5000,
    people: gente.map((n, i) => ({ id: id(n), name: n, at: i + 1 })),
    expenses: gastos.map((g, i) => ({
      id: `g${i}`,
      desc: g['o quê'],
      amount: +g.valor.replace(',', '.'),
      payer: id(g.pagou),
      among: g['divide entre'].split(', ').map(id),
      at: 10 + i,
    })),
    deleted: [],
  };
  const pago = { id: 'p1', desc: 'Pagamento', kind: 'payment', amount: 50, payer: 'lia', among: ['fernando'], at: 99 };
  const esperado = (lia) => [
    ['mengla', 'fernando', 17443],
    ['lia', 'fernando', lia],
    ['klinsmann', 'fernando', 7361],
    ['klinsmann', 'julia', 3472],
  ];
  assert.deepEqual(acertoDoApp(noBanco(s)), esperado(11784));
  assert.deepEqual(acertoDoApp(noBanco({ ...s, expenses: [...s.expenses, pago] })), esperado(6784));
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
  const mapa = (o) => new Map(Object.entries(o));
  assert.deepEqual(app.semMigalha(mapa({ a: 2, b: -2 })), mapa({ a: 0, b: 0 }));
  assert.deepEqual(app.semMigalha(mapa({ a: 1000, b: 2, c: -1001, d: -1 })), mapa({ a: 1000, b: 0, c: -1000, d: 0 }));
  assert.equal(app.MIGALHA, 2);
});

test('quem pagou 2 centavos a menos sai do falta pagar, nas três cópias da conta', () => {
  // R$ 100,00 entre três que a Ana pagou: o Beto deve 33,33 e pagou 33,31
  const s = noBanco({
    v: 2,
    name: 'racha',
    updatedAt: 5000,
    people: ['ana', 'beto', 'caio'].map((id, i) => ({ id, name: id, at: i + 1 })),
    expenses: [
      { id: 'g1', desc: 'Mercado', amount: 100, payer: 'ana', among: ['ana', 'beto', 'caio'], at: 10 },
      { id: 'p1', desc: 'Pagamento', kind: 'payment', amount: 33.31, payer: 'beto', among: ['ana'], at: 11 },
    ],
    deleted: [],
  });
  const esperado = [['caio', 'ana', 3333]];
  assert.deepEqual(acertoDoApp(s), esperado);
  assert.deepEqual(
    sw.acerto(s).map(({ from, to, c }) => [from, to, c]),
    esperado,
  );
  assert.deepEqual(
    servidor.acerto(s).map(({ de, pra, c }) => [de, pra, c]),
    esperado,
  );
});

test('id só de números não muda a ordem: no empate, quem vem antes na turma paga antes (#452)', () => {
  // dois devem 10 a quem pagou; o "87" entrou por último e, num objeto, iria pra frente
  const s = noBanco({
    v: 2,
    name: 'evento',
    updatedAt: 5000,
    people: [
      { id: 'ana', name: 'Ana', at: 1 },
      { id: 'bia', name: 'Bia', at: 2 },
      { id: '87', name: 'Caio', at: 3 },
    ],
    expenses: [{ id: 'g1', desc: 'pizza', amount: 30, payer: 'ana', among: ['ana', 'bia', '87'], at: 10 }],
    deleted: [],
    gone: [],
  });
  const esperado = [
    ['bia', 'ana', 1000],
    ['87', 'ana', 1000],
  ];
  assert.deepEqual(acertoDoApp(s), esperado);
  assert.deepEqual(
    sw.acerto(s).map(({ from, to, c }) => [from, to, c]),
    esperado,
  );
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

// o MCP (servidor/src/mcp.js) anota gasto e mostra a conta sem o app: o que ele grava e lê tem que ser o que o app
// gravaria e leria
test('a sala que o servidor grava é a do clean() do app, até com lixo dentro', () => {
  const lixo = [null, 7, 'x', {}, [], { id: 'A!', name: 'Ana', amount: 1 }, { id: 'ok1', name: ' ', amount: 'nada' }];
  for (let semente = 1; semente <= SALAS; semente++) {
    const s = sala(semente);
    s.name = 'praia 🏖️'.repeat(semente % 7);
    s.campoNovo = 1;
    s.people[0].name = `${'a'.repeat(28 + (semente % 3))}😳`; // o corte em 30 cai no meio do emoji
    s.people[0].fone = '83';
    for (const [i, e] of s.expenses.entries()) {
      if (i % 3 === 0) Object.assign(e, { by: 'Ana', byId: i % 2 ? 'ana' : 'A!', forgiven: true, cor: 'azul' });
      if (i % 4 === 1) e.amount += 0.004;
      if (i % 5 === 2) e.among = [...e.among, 'NÃO'];
    }
    s.gone = [{ id: 'g1', amount: 3.333, by: 'Bia', to: 'g2', lostTo: 'X!', goneAt: '5' }, ...lixo];
    s.people.push(...lixo);
    s.expenses.push(...lixo);
    s.deleted.push(...lixo);
    assert.deepEqual(limpa(s), app.clean(s), `sala(${semente})`);
  }
  for (const v of [null, undefined, 'x', 3]) assert.equal(limpa(v), app.clean(v));
});

test('os saldos do servidor são os do app, pessoa por pessoa', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const s = noBanco(sala(semente));
    assert.deepEqual([...saldos(limpa(s))], [...app.balances(s)], `sala(${semente})`);
  }
});

test('o gasto novo do servidor divide o centavo igual ao app', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  for (const pagou of ['a', 'c', 'g', 'fora'])
    for (let n = 1; n <= ids.length; n++)
      for (let c = 1; c <= 60; c++)
        for (let pos = 0; pos < 8; pos++) {
          const quem = ids.slice(0, n),
            // o app só grava as partes quando o valor não fecha no centavo
            doApp = c % n ? app.sharesGirando(c, quem, pos, pagou) : undefined;
          assert.deepEqual(partesIguais(c, quem, pos, pagou), doApp, `${c} entre ${n}, pagou ${pagou}, posição ${pos}`);
        }
});
