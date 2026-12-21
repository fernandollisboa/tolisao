// o aviso no celular do evento esquecido antes de o esquecer desligar o aviso: ao abrir o site, sai a inscrição de
// cada evento escondido que ainda tinha o aviso ligado. Migração: sai junto com o desligaEsquecidos()
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const { desligaEsquecidos, poe, desligados } = doApp(
  ['desligaEsquecidos'],
  `const DEVICE = 'tolisa', desligados = [], localStorage = {}, gaveta = (k) => JSON.parse(localStorage[k]);
   const desligaAviso = (id) => desligados.push(id);
   const poe = (o) => { for (const k in localStorage) delete localStorage[k]; Object.assign(localStorage, o); desligados.length = 0; };`,
  ['poe', 'desligados'],
);
const sala = (c) => c.repeat(64);

test('abrir o site desliga o aviso dos eventos esquecidos que ainda tinham ele ligado', () => {
  poe({
    [`tolisa:${sala('a')}`]: JSON.stringify({ hidden: true, pushOn: 'julia' }), // esquecido com aviso
    [`tolisa:${sala('b')}`]: JSON.stringify({ hidden: true }), // esquecido sem aviso
    [`tolisa:${sala('c')}`]: JSON.stringify({ pushOn: 'julia' }), // na lista, com aviso
    tolisa: JSON.stringify({ myName: 'Júlia' }),
    'tolisa:nãoésala': JSON.stringify({ hidden: true, pushOn: 'julia' }),
  });
  desligaEsquecidos();
  assert.deepEqual(desligados, [sala('a')]);
});
