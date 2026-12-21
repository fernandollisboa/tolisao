// Meus eventos, contado da cópia de cada evento no aparelho: o extrato (o que já me pagaram), a data de cada um (o
// parado em que me devem diz há quanto tempo) e os quitados antigos, que só recolhem com a lista cheia.
// E o perdão, que só aparece pra dívida pequena que já passou um dia. O e2e da lista continua no meus-eventos.feature
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const DIA = 86400000;
const CONTA = ['MIGALHA', 'centavos', 'shares', 'shareOf', 'balances', 'semMigalha', 'soma', 'settlements'];
const app = doApp(
  [...CONTA, 'CURRENCY', 'reais', 'comSifrao', 'esc', 'diasDesde', 'quando', 'AMPULHETA'].concat(
    ['PARADO_DIAS', 'QUITADO_LISTA', 'QUITADO_HORAS', 'saldoNo', 'extratoEventos', 'listaEventos'],
    ['PERDOA_ATE', 'idadeDaDivida', 'perdoavel'],
  ),
  `let state = null, groupId = null; const poe = (s, aberto = null) => { state = s; groupId = aberto; };`,
  ['poe'],
);
const texto = (t) => t.replace(/\u00a0/g, ' ');
const pessoa = (id) => ({ id, name: id[0].toUpperCase() + id.slice(1), at: 1 });
const gasto = (id, reais, payer, among, at = Date.now()) => ({ id, desc: id, amount: reais, payer, among, at });
const pagou = (id, reais, de, pra, extra = {}) => ({ ...gasto(id, reais, de, [pra]), kind: 'payment', ...extra });
/** um evento da lista, eu sendo a Lia */
const evento = (id, expenses, at = Date.now()) => ({
  id,
  nome: id,
  me: 'lia',
  at,
  snap: { people: ['lia', 'julia', 'mengla'].map(pessoa), expenses },
});
/** o extrato sem html: "rótulo valor" por linha */
const extrato = (evs) =>
  [
    ...texto(app.extratoEventos(evs)).matchAll(
      /<span class="l">([^<]*)<\/span><span class="d"><\/span><span class="v[^"]*">([^<]*)</g,
    ),
  ].map(([, l, v]) => `${l} ${v}`);
/** a lista sem html: [nome, a data (ou o há quanto tempo está parado)], à vista e recolhidos */
const lista = (evs) => {
  const h = app.listaEventos(evs, false),
    [vista, antigos = ''] = h.split('<details class="antigos">');
  const ev = (t) =>
    [
      ...t.matchAll(
        /<span class="l">([^<]*)<\/span>[\s\S]*?<div class="sub"><span>[^<]*<\/span>(?:<span>([^<]*)<\/span>|<span class="parado"><svg[\s\S]*?<\/svg>([^<]*)<\/span>)/g,
      ),
    ].map(([, nome, data, parado]) => [nome, parado ? `parado ${parado}` : data]);
  return { vista: ev(vista), antigos: ev(antigos) };
};

test('o extrato soma o que já me pagaram, em todos os eventos: o perdão e o que eu paguei não entram', () => {
  const evs = [
    // no praia a Mengla me deve R$ 100,00: pagou 60 e eu perdoei 40
    evento('praia', [
      gasto('casa', 200, 'lia', ['lia', 'mengla']),
      pagou('p1', 60, 'mengla', 'lia'),
      pagou('p2', 40, 'mengla', 'lia', { forgiven: true }),
    ]),
    // no churras eu devia R$ 30,00 pra Júlia e paguei
    evento('churras', [gasto('carne', 60, 'julia', ['julia', 'lia']), pagou('p3', 30, 'lia', 'julia')]),
  ];
  assert.deepEqual(extrato(evs), ['já me pagaram R$ 60,00']);
  // com saldo nos dois, o me devem e o eu devo, um sem descontar o outro
  evs[1].snap.expenses.pop();
  assert.deepEqual(extrato(evs), ['eu devo R$ 30,00', 'já me pagaram R$ 60,00']);
  evs[0].snap.expenses.pop();
  assert.deepEqual(extrato(evs), ['me devem R$ 40,00', 'eu devo R$ 30,00', 'já me pagaram R$ 60,00']);
  // com um evento só, a conta dele já está na lista
  assert.deepEqual(extrato([evs[0]]), ['já me pagaram R$ 60,00']);
});

test('evento parado em que me devem diz há quanto tempo; o parado em que eu devo fica só com a data', () => {
  const meDevem = [gasto('casa', 60, 'lia', ['lia', 'julia'])],
    euDevo = [gasto('carne', 60, 'julia', ['lia', 'julia'])];
  app.poe(null);
  assert.deepEqual(
    lista([
      evento('churras', euDevo, Date.now() - 10 * DIA),
      evento('praia', meDevem, Date.now() - 12 * DIA),
      evento('bar', meDevem, Date.now() - 6 * DIA),
    ]).vista,
    [
      ['churras', 'há 1 semana'],
      ['praia', 'parado há 12 dias'],
      ['bar', 'há 6 dias'],
    ],
  );
});

test('quitado antigo só recolhe com a lista cheia, e o evento aberto fica sempre à vista', () => {
  const quite = [],
    meDevem = [gasto('casa', 60, 'lia', ['lia', 'julia'])];
  const bar = evento('bar', quite, Date.now() - 2 * DIA),
    praia = evento('praia', meDevem),
    churras = evento('churras', quite, Date.now() - 30 * DIA);
  app.poe(null, 'churras');
  // com poucos eventos, o quitado antigão fica à vista pra sempre
  assert.deepEqual(lista([churras, bar]).antigos, []);
  assert.deepEqual(
    lista([churras, bar]).vista.map(([n]) => n),
    ['churras', 'bar'],
  );
  // com três, quem acertou tudo há mais de um dia desce, menos o aberto
  const cheia = lista([churras, praia, bar]);
  assert.deepEqual(
    cheia.vista.map(([n]) => n),
    ['churras', 'praia'],
  );
  assert.deepEqual(
    cheia.antigos.map(([n]) => n),
    ['bar'],
  );
  assert.match(app.listaEventos([churras, praia, bar], false), /<summary>1 quitado antigo<\/summary>/);
  // quite de hoje ainda fica à vista
  assert.deepEqual(lista([churras, praia, evento('bar', quite, Date.now() - 3600000)]).antigos, []);
});

test('só dívida pequena, e de pelo menos um dia, se perdoa', () => {
  // a Mengla deve pra Lia o que couber em `reais`, com o último gasto dela há `dias` dias
  const caso = (reais, dias) => {
    app.poe({
      people: ['lia', 'mengla'].map(pessoa),
      expenses: [gasto('casa', reais * 2, 'lia', ['lia', 'mengla'], Date.now() - dias * DIA)],
    });
    return app.perdoavel('mengla', reais * 100);
  };
  for (const [reais, dias, pode] of [
    [3.61, 1, true],
    [49.99, 30, true],
    [3.61, 0, false], // de hoje ainda é cedo
    [50, 5, false], // de R$ 50,00 pra cima não se perdoa, só se dá baixa
    [174.43, 30, false],
  ])
    assert.equal(caso(reais, dias), pode, `R$ ${reais}, ${dias} dias`);
});
