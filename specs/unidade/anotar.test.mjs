// o anotar: o valor entra pelos centavos, como no app do banco, e a divisão igual que não fecha no centavo
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const app = doApp(
  [
    'CURRENCY',
    'reais',
    'mascara',
    'centavos',
    'shares',
    'sharesDoPagante',
    'sharesGirando',
    'ehIgual',
    'sharesDoIgual',
  ],
  '',
);

test('o valor entra pelos centavos, tecla por tecla, e apagar tira o último dígito', () => {
  const campo = { value: '' };
  const digita = (t) => {
    campo.value += t;
    app.mascara(campo);
    return campo.value;
  };
  assert.deepEqual([...'5000'].map(digita), ['0,05', '0,50', '5,00', '50,00']);
  campo.value = campo.value.slice(0, -1); // o apagar do teclado
  app.mascara(campo);
  assert.equal(campo.value, '5,00');
  assert.equal(digita('1234567'), '5.001.234,56', 'até 9 dígitos');
  campo.value = 'R$ 0,0';
  app.mascara(campo);
  assert.equal(campo.value, '', 'só zero fica vazio');
});

test('editar só a descrição não muda quem leva o centavo a mais', () => {
  // R$ 100,00 entre três que a Ana pagou sem entrar: o centavo gira pela posição do gasto
  const among = ['beto', 'caio', 'duda'],
    gasto = (extra = {}) => ({ id: 'g', desc: 'Mercado', amount: 100, payer: 'ana', among, at: 1, ...extra });
  const naPosicao = (pos) => app.sharesGirando(10000, among, pos, 'ana');
  // anotado na posição 2 (o primeiro gasto da lista saiu depois): editado agora na 1, o centavo fica onde estava
  const velho = gasto({ shares: naPosicao(2) });
  assert.notDeepEqual(naPosicao(2), naPosicao(1));
  assert.deepEqual(app.sharesDoIgual(velho, gasto({ desc: 'Feira' }), 1), naPosicao(2));
  // o gasto antigo, sem as partes gravadas, continua sem: o centavo segue com o primeiro da lista
  assert.equal(app.sharesDoIgual(gasto(), gasto({ desc: 'Feira' }), 1), undefined);
  // mudou o valor, quem divide ou quem pagou: gira de novo, pela posição de agora
  for (const novo of [gasto({ amount: 200 }), gasto({ among: ['caio', 'beto', 'duda'] }), gasto({ payer: 'eva' })])
    assert.deepEqual(
      app.sharesDoIgual(velho, novo, 1),
      app.sharesGirando(Math.round(novo.amount * 100), novo.among, 1, novo.payer),
    );
  // gasto novo: quem pagou e divide fica com o centavo que sobra
  assert.deepEqual(app.sharesDoIgual(undefined, gasto({ among: ['ana', 'beto', 'caio'] }), 0), {
    ana: 3332,
    beto: 3334,
    caio: 3334,
  });
});
