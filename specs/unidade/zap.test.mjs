// o que vai pro zap: a cobrança de quem me deve (o tom pela idade da dívida, a frase que roda a cada vez, o
// aniversário da dívida) e a comanda do evento (o tom do evento parado, quem deve o mesmo numa linha só, os itens da
// imagem). O e2e de cobrar e de mandar a comanda continua no acerto.feature
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const DIA = 86400000;
const CONTA = ['MIGALHA', 'centavos', 'shares', 'shareOf', 'balances', 'semMigalha', 'soma', 'settlements', 'nameOf'];
const DINHEIRO = ['CURRENCY', 'reais', 'comSifrao'];
// o que o zap usa da página: o evento aberto e o pix de cada um
const PAGINA = `
  let state = null; const pixKeys = {};
  const evento = () => state.name, shareUrl = (quem, dir = 'sextou') => 'LINK/' + dir;
  const poe = (s, pix = {}) => { state = s; Object.assign(pixKeys, pix); };
`;
const app = doApp(
  [...CONTA, ...DINHEIRO, 'PARADO_DIAS', 'ESQUECIDO_DIAS', 'diasDesde', 'idadeDaDivida', 'aniversario'].concat(
    ['COBRANCAS', 'COBRANCAS_NATAL', 'fraseDeCobrar', 'summaryText', 'juntaNomes', 'gruposDoValor'],
    ['TETO_ITENS', 'itensDaComanda'],
  ),
  PAGINA,
  ['poe'],
);
/** o R$ vem com espaço que não quebra: aqui fica o espaço comum, como se lê */
const texto = (t) => t.replace(/\u00a0/g, ' ');
const pessoa = (id) => ({ id, name: id[0].toUpperCase() + id.slice(1), at: 1 });
const gasto = (id, reais, payer, among, at = Date.now()) => ({ id, desc: id, amount: reais, payer, among, at });

test('a cobrança muda de tom conforme a dívida envelhece', () => {
  const frase = (dias, vez = 0, natal = false) =>
    texto(app.fraseDeCobrar(dias, vez, natal)('Mengla', app.comSifrao(17443), 'Fernando', 'bailedamada'));
  for (const [dias, primeira] of [
    [0, '💅 Mengla, não tô cobrando, só lembrando: faltam R$ 174,43 pra Fernando no *bailedamada*'],
    [7, '💅 Mengla, não tô cobrando, só lembrando: faltam R$ 174,43 pra Fernando no *bailedamada*'],
    [8, '🙈 Mengla, odeio ser essa pessoa, mas faltam R$ 174,43 pra Fernando no *bailedamada*'],
    [30, '🙈 Mengla, odeio ser essa pessoa, mas faltam R$ 174,43 pra Fernando no *bailedamada*'],
    [31, '🥲 Mengla, tô lisa, socorro: faltam R$ 174,43 pra Fernando no *bailedamada*'],
    [400, '🥲 Mengla, tô lisa, socorro: faltam R$ 174,43 pra Fernando no *bailedamada*'],
  ])
    assert.equal(frase(dias), primeira, `${dias} dias`);
  // no natal, as mesmas três fases de gorro
  assert.match(frase(7, 0, true), /^🎅 /);
  assert.match(frase(8, 0, true), /^📜 /);
  assert.match(frase(31, 0, true), /^💌 /);
});

test('cobrar de novo a mesma pessoa lembra de outro jeito, e a frase volta a rodar', () => {
  assert.equal(
    texto(app.fraseDeCobrar(7, 1, false)('Mengla', app.comSifrao(17443), 'Fernando', 'bailedamada')),
    '🍻 Mengla, o *bailedamada* foi bom demais, né? só faltam R$ 174,43 pra Fernando',
  );
  for (const natal of [false, true])
    for (const dias of [0, 8, 31]) {
      const n = (natal ? app.COBRANCAS_NATAL : app.COBRANCAS).find((f) => dias <= f.ate).frases.length;
      for (let vez = 0; vez < 2 * n; vez++)
        assert.notEqual(
          app.fraseDeCobrar(dias, vez, natal),
          app.fraseDeCobrar(dias, vez + 1, natal),
          `${dias}, ${vez}`,
        );
      assert.equal(
        app.fraseDeCobrar(dias, n, natal),
        app.fraseDeCobrar(dias, 0, natal),
        'depois da última, a primeira',
      );
    }
});

test('a cobrança diz quantos dias a dívida faz, contados do último gasto de quem deve', () => {
  const s = {
    name: 'praia',
    people: ['ana', 'bia'].map(pessoa),
    expenses: [gasto('pizza', 60, 'ana', ['ana', 'bia'], Date.now() - 7 * DIA)],
  };
  app.poe(s);
  assert.equal(app.aniversario('bia'), '\n🎂 hoje a dívida completa 1 semana. já saiu da maternidade 🏥');
  s.expenses[0].at = Date.now() - 12 * DIA;
  assert.equal(app.aniversario('bia'), '\n🎂 hoje a dívida completa 12 dias');
  s.expenses[0].at = Date.now();
  assert.equal(app.aniversario('bia'), '', 'do mesmo dia não diz nada');
});

/** o churras dos cenários: a Júlia pagou R$ 90,00 pros três, e o evento mudou há `dias` dias */
const churras = (dias) => ({
  name: 'churras',
  updatedAt: Date.now() - dias * DIA,
  people: ['fernando', 'julia', 'lia'].map(pessoa),
  expenses: [gasto('carne', 90, 'julia', ['fernando', 'julia', 'lia'])],
});

test('a comanda de evento parado muda o tom, e depois de um mês quem cobra é a diva', () => {
  for (const [dias, abre] of [
    [6, '🧾 acerto do *churras*'],
    [10, '👀 lembra do *churras*? faz 10 dias e ainda tem R$ 60,00 pendurado…'],
    [40, '💅 meu bem, o *churras* faz 40 dias e tem R$ 60,00 pendurado. fiado tem limite, viu?'],
  ]) {
    app.poe(churras(dias));
    assert.equal(texto(app.summaryText()).split('\n')[0], abre, `${dias} dias`);
  }
  app.poe(churras(10));
  assert.equal(
    texto(app.summaryText()),
    [
      '👀 lembra do *churras*? faz 10 dias e ainda tem R$ 60,00 pendurado…',
      '',
      '👉 pra *Julia*',
      '• Fernando e Lia: R$ 30,00 cada',
      '',
      'tudo aqui 👉 LINK/sextou',
    ].join('\n'),
  );
});

test('na comanda, quem deve o mesmo pra mesma pessoa vira uma linha só, com o pix uma vez', () => {
  // R$ 75,01 em três: o centavo a mais fica em alguém, e a linha vai com o valor de cima
  app.poe(
    {
      name: 'churras',
      updatedAt: Date.now(),
      people: ['ana', 'bia', 'caio', 'duda'].map(pessoa),
      expenses: [gasto('churrasco', 75.01, 'ana', ['bia', 'caio', 'duda'])],
    },
    { ana: 'ana@exemplo.com' },
  );
  assert.equal(
    texto(app.summaryText()),
    [
      '🧾 acerto do *churras*',
      '',
      '👉 pra *Ana* · pix ana@exemplo.com',
      '• Bia, Caio e Duda: R$ 25,01 cada',
      '',
      'tudo aqui 👉 LINK/sextou',
    ].join('\n'),
  );
  // valores diferentes não se juntam; um só não leva o "cada"
  const t = (from, cents) => ({ from, to: 'ana', cents });
  assert.deepEqual(app.gruposDoValor([t('bia', 2500), t('caio', 2499), t('duda', 4000)]).map(texto), [
    '• Bia e Caio: R$ 25,00 cada',
    '• Duda: R$ 40,00',
  ]);
});

test('a comanda de uma viagem longa traz os 25 gastos mais novos, e o total soma tudo', () => {
  const gastos = Array.from({ length: 80 }, (_, i) => gasto(`g${i}`, 10, 'ana', ['ana', 'bia']));
  gastos.splice(40, 0, { ...gasto('pago', 50, 'bia', ['ana']), kind: 'payment' });
  const { items, fora, totalCents } = app.itensDaComanda(gastos);
  assert.equal(items.length, 25);
  assert.deepEqual(
    items.map((e) => e.id),
    Array.from({ length: 25 }, (_, i) => `g${79 - i}`),
    'do mais novo pro mais velho',
  );
  assert.equal(fora, 55);
  assert.equal(totalCents, 80000, 'o pagamento não é gasto');
  assert.deepEqual(app.itensDaComanda(gastos.slice(0, 3)).fora, 0);
});
