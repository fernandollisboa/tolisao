// o merge(): dois aparelhos mexem no mesmo evento sem se ver, e o sync junta os dois. União por id, apagar vence,
// e a mesma conta tem que sair dos dois lados, senão cada aparelho mostra uma nota
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';
import { sala, sorteio } from './_salas.mjs';

const app = doApp(
  ['MIGALHA', 'centavos', 'okId', 'apara', 'str', 'RACHA_MAX', 'clean', 'poda', 'canon', 'merge'].concat([
    'shares',
    'shareOf',
    'balances',
    'semMigalha',
    'soma',
  ]),
);
const SALAS = 1000;
const copia = (x) => structuredClone(x);

/** o que um aparelho faz offline numa cópia do evento: anota, apaga, edita (apaga e põe outro no lugar) e tira gente */
function mexe(s, semente) {
  const { n, int, um } = sorteio(semente);
  s = copia(s);
  const apaga = (e, to, goneAt) => {
    s.expenses = s.expenses.filter((x) => x.id !== e.id);
    s.deleted.push(e.id);
    s.gone.push({ id: e.id, desc: e.desc, amount: e.amount, at: e.at, by: 'Ana', goneAt, ...(to ? { to } : {}) });
  };
  for (let k = int(1, 4); k > 0; k--) {
    const quem = s.people.map((p) => p.id),
      e = s.expenses.length ? um(s.expenses) : null,
      novo = { id: `n${semente}x${k}`, desc: 'novo', amount: int(1, 9999) / 100, payer: um(quem), among: [um(quem)] };
    const o = n();
    if (o < 0.4 || !e) s.expenses.push({ ...novo, at: 3000 + semente * 10 + k });
    else if (o < 0.6) apaga(e, null, 6000 + semente * 10 + k);
    else if (o < 0.85) {
      s.expenses.push({ ...e, ...novo, at: e.at });
      apaga(e, novo.id, 6000 + semente * 10 + k);
    } else if (s.people.length > 1) {
      // o ✕ numa pessoa: sai da turma aqui e vai pro deleted, mesmo se outro aparelho pôr ela num gasto
      const p = um(s.people);
      s.people = s.people.filter((x) => x.id !== p.id);
      s.deleted.push(p.id);
    }
  }
  return s;
}

test('juntar com ele mesmo não muda nada, e juntar de novo também não', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const a = app.merge(sala(semente), null),
      b = mexe(a, semente + 1e6),
      ab = app.merge(a, b);
    assert.equal(app.canon(app.merge(ab, ab)), app.canon(ab), `sala(${semente}) com ela mesma`);
    assert.equal(app.canon(app.merge(ab, b)), app.canon(ab), `sala(${semente}) de novo com b`);
    assert.equal(app.canon(app.merge(ab, a)), app.canon(ab), `sala(${semente}) de novo com a`);
  }
});

test('os dois aparelhos chegam na mesma conta, seja quem for que junta', () => {
  for (let semente = 1; semente <= SALAS; semente++) {
    const base = app.merge(sala(semente), null),
      a = mexe(base, semente + 1e6),
      b = mexe(base, semente + 2e6);
    const ab = app.merge(a, b),
      ba = app.merge(b, a),
      ids = (s) => s.expenses.map((e) => e.id).sort();
    assert.deepEqual(ids(ab), ids(ba), `sala(${semente}): os itens`);
    assert.deepEqual(app.balances(ab), app.balances(ba), `sala(${semente}): os saldos`);
  }
});

test('apagado num aparelho não volta pelo outro', () => {
  const base = app.merge(sala(7), null),
    [e] = base.expenses;
  const a = mexe(base, 1),
    b = copia(base);
  b.deleted.push(e.id);
  b.expenses = b.expenses.filter((x) => x.id !== e.id);
  assert.ok(!app.merge(a, b).expenses.some((x) => x.id === e.id));
  assert.ok(!app.merge(b, a).expenses.some((x) => x.id === e.id));
});

test('quem está num gasto não sai da turma, mesmo com o ✕ no outro aparelho', () => {
  const base = {
    v: 2,
    name: 'x',
    updatedAt: 1,
    people: [
      { id: 'ana', name: 'Ana', at: 1 },
      { id: 'bia', name: 'Bia', at: 2 },
    ],
  };
  const a = { ...copia(base), people: [base.people[0]], deleted: ['bia'] };
  const b = { ...copia(base), expenses: [{ id: 'g', amount: 10, payer: 'ana', among: ['ana', 'bia'], at: 3 }] };
  for (const m of [app.merge(a, b), app.merge(b, a)]) {
    assert.deepEqual(
      m.people.map((p) => p.id),
      ['ana', 'bia'],
    );
    assert.ok(!m.deleted.includes('bia'));
  }
});

test('duas edições do mesmo item: vale a mais nova, e a outra fica no gone dizendo quem ganhou', () => {
  const g = { id: 'g', desc: 'pizza', amount: 90, payer: 'ana', among: ['ana', 'bia'], at: 1 };
  const base = {
    v: 2,
    name: 'x',
    updatedAt: 1,
    people: [
      { id: 'ana', name: 'Ana', at: 1 },
      { id: 'bia', name: 'Bia', at: 2 },
    ],
    expenses: [g],
  };
  /** o aparelho edita a pizza pra `amount`, à hora `goneAt`: o item novo `id` toma o lugar do g */
  const edita = (id, amount, goneAt, by) => ({
    ...copia(base),
    expenses: [{ ...g, id, amount }],
    deleted: ['g'],
    gone: [{ id: 'g', desc: 'pizza', amount: 90, at: 1, by, goneAt, to: id }],
  });
  const a = edita('ga', 100, 500, 'Ana'),
    b = edita('gb', 120, 900, 'Bia');
  for (const m of [app.merge(a, b), app.merge(b, a)]) {
    assert.deepEqual(
      m.expenses.map((e) => [e.id, e.amount]),
      [['gb', 120]],
      'só a edição mais nova conta',
    );
    assert.equal(m.gone.find((x) => x.id === 'g').to, 'gb');
    assert.deepEqual(
      m.gone.find((x) => x.id === 'ga'),
      {
        id: 'ga',
        desc: 'pizza',
        amount: 100,
        at: 1,
        by: 'Ana',
        goneAt: 500,
        lostTo: 'gb',
      },
    );
    assert.ok(m.deleted.includes('ga'));
  }
  // mesma hora nos dois: ganha o id maior, e os dois aparelhos escolhem igual
  const c = edita('gc', 100, 700, 'Ana'),
    d = edita('gd', 120, 700, 'Bia');
  assert.deepEqual(
    app.merge(c, d).expenses.map((e) => e.id),
    ['gd'],
  );
  assert.deepEqual(
    app.merge(d, c).expenses.map((e) => e.id),
    ['gd'],
  );
});

// o Firebase não guarda null, lista vazia nem objeto vazio: a sala que volta do banco sem o deleted: [] e o gone: []
// do merge() é a mesma sala, senão o sync regrava ela a cada poll (#427): a nota parada na tela só lê
test('o sync vê a sala que volta do banco sem as listas vazias como a mesma', () => {
  const s = app.merge(sala(1), sala(1));
  const doBanco = JSON.parse(JSON.stringify({ ...s, deleted: undefined, gone: undefined }));
  assert.equal(app.canon(app.merge(s, doBanco)), app.canon(doBanco));
  assert.notEqual(app.canon({ ...doBanco, deleted: ['gx'] }), app.canon(doBanco));
});
