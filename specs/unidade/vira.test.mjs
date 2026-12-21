// o vira do quite: a caixa e as linhas do Falta pagar são refeitas a cada render, e o --vq diz quanto da passagem já
// foi, pra animação retomar de onde estava. Passada a passagem, o valor fica parado: o render sem mudança não mexe no
// estilo da nota (#435)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const { vqDe, VIRA_MS } = doApp(['VIRA_MS', 'vqDe']);

test('durante a passagem, o atraso é o tempo que já passou', () => {
  for (const [em, agora, vq] of [
    [1000, 1000, '0ms'],
    [1000, 1400, '-400ms'],
    [1000, 1000 + VIRA_MS - 1, `-${VIRA_MS - 1}ms`],
  ])
    assert.equal(vqDe(em, agora), vq, `virou em ${em}, agora ${agora}`);
});

test('depois da passagem (ou sem ter virado), o atraso é sempre o mesmo', () => {
  const parado = vqDe(1000, 1000 + VIRA_MS);
  for (const [em, agora] of [
    [1000, 1000 + VIRA_MS + 1],
    [1000, 1000 + 60 * 60 * 1000],
    [0, Date.now()],
  ])
    assert.equal(vqDe(em, agora), parado, `virou em ${em}, agora ${agora}`);
});

test('o atraso parado deixa até a última linha no fim da animação', () => {
  // a última linha do Falta pagar começa .99s depois e dura .35s (o vira do style.css)
  assert.ok(-parseFloat(vqDe(0, Date.now())) >= 990 + 350);
});
