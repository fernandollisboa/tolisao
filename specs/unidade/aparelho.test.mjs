// o aparelho de quem já usava o site: as chaves soltas de antes (racha:…) mudam pras duas gavetas (tolisa e
// tolisa:<sala>), e o último evento, que morava na gaveta do aparelho, passa pra gaveta dele. O tok do pix não pode
// se perder: o velho só sai depois que o novo gravou
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const { migraChavesVelhas, migraUltimoEvento, aparelho } = doApp(
  ['ls', 'DEVICE', 'gaveta', 'mexe', 'device', 'migraChavesVelhas', 'migraUltimoEvento'],
  `const dados = {}; let cheio = false;
   const localStorage = Object.defineProperties(dados, {
     getItem: { value: (k) => (k in dados ? dados[k] : null) },
     setItem: { value: (k, v) => { if (cheio) throw new Error('QuotaExceededError'); dados[k] = String(v); } },
     removeItem: { value: (k) => { delete dados[k]; } },
   });
   const aparelho = (antes, lotado = false) => { for (const k of Object.keys(dados)) delete dados[k]; Object.assign(dados, antes); cheio = lotado; return dados; };`,
  ['aparelho'],
);
const SALA = 'a'.repeat(64);
const json = (o) => JSON.parse(o);

test('as chaves de antes mudam pras gavetas, com quem eu sou e o tok do pix, e as velhas saem', () => {
  const ls = aparelho({
    [`racha:${SALA}:me`]: 'fernando',
    [`racha:${SALA}:pixtok:fernando`]: 'tok-antigo',
    'racha:visitas': '4',
    'racha:room': JSON.stringify({ code: 'bailedamada', id: SALA }),
  });
  migraChavesVelhas();
  migraUltimoEvento();
  assert.deepEqual(Object.keys(ls).sort(), ['tolisa', `tolisa:${SALA}`]);
  const sala = json(ls[`tolisa:${SALA}`]);
  assert.equal(sala.me, 'fernando');
  assert.deepEqual(sala.pixTokens, { fernando: 'tok-antigo' });
  assert.equal(sala.code, 'bailedamada');
  assert.deepEqual(json(ls.tolisa), { visits: 4 });
});

test('aparelho cheio: as chaves de antes ficam, pra não perder o tok do pix', () => {
  const antes = { [`racha:${SALA}:me`]: 'fernando', [`racha:${SALA}:pixtok:fernando`]: 'tok-antigo' };
  const ls = aparelho(antes, true);
  migraChavesVelhas();
  assert.deepEqual(ls, antes);
});

test('o último evento de antes da lista vira um evento da lista, com o código pra reabrir', () => {
  const ls = aparelho({
    tolisa: JSON.stringify({ visits: 3, lastRoom: { code: 'bailedamada', id: SALA } }),
    [`tolisa:${SALA}`]: JSON.stringify({ me: 'lia' }),
  });
  migraUltimoEvento();
  assert.deepEqual(json(ls.tolisa), { visits: 3 });
  const sala = json(ls[`tolisa:${SALA}`]);
  assert.equal(sala.me, 'lia');
  assert.equal(sala.code, 'bailedamada');
  assert.equal(typeof sala.openedAt, 'number');
});

test('aparelho cheio: o último evento fica na gaveta do aparelho até dar pra mudar', () => {
  const antes = { tolisa: JSON.stringify({ lastRoom: { code: 'bailedamada', id: SALA } }) };
  const ls = aparelho(antes, true);
  migraUltimoEvento();
  assert.deepEqual(ls, antes);
});
