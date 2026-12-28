// o QR (qr.js): o app do banco só lê se cada quadradinho estiver no lugar. As impressões daqui saíram de matrizes
// conferidas módulo a módulo contra outro gerador (o qrcode-terminal que vem no npm)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { doApp } from './_recorte.mjs';

const arq = path.join(import.meta.dirname, '..', '..', 'qr.js');
const { qrMatriz, qrSvg } = vm.runInThisContext(
  `(() => {${fs.readFileSync(arq, 'utf8')}\nreturn { qrMatriz, qrSvg };})()`,
  { filename: arq },
);
const { pixCode } = doApp(['crc16', 'tlv', 'pixCode']);
const texto = (n) => 'https://tolisa.com.br/?evento='.padEnd(n, 'abcdefghij0123456789').slice(0, n);
const lado = (t) => qrMatriz(t)?.length ?? null;
const impressao = (t) =>
  createHash('sha256')
    .update(
      qrMatriz(t)
        .map((l) => l.map((p) => +p).join(''))
        .join('\n'),
    )
    .digest('hex')
    .slice(0, 16);

test('o texto maior pede um QR maior, até 230 bytes', () => {
  // [bytes, módulos de lado]
  for (const [n, m] of [
    [14, 21],
    [15, 25],
    [106, 41],
    [107, 45],
    [154, 45],
    [155, 49],
    [192, 49],
    [193, 53],
    [230, 53],
    [231, null],
  ])
    assert.equal(lado(texto(n)), m, `${n} bytes`);
});

test('cada tamanho sai igual ao de outro gerador', () => {
  const certas = [
    [14, '0309c73dd8a6957f'],
    [40, 'bf1179b73b9f274c'],
    [106, '017dd194e383b3af'],
    [107, '52f430dbb4221bfc'],
    [150, 'de9743f9403b1d2a'],
    [170, '7918fc015e1aa933'],
    [200, 'e274dc640afaf997'],
    [230, '66159db80d7d601f'],
  ];
  for (const [n, certa] of certas) assert.equal(impressao(texto(n)), certa, `${n} bytes`);
});

test('o pix cabe no QR, até com a chave e o nome mais compridos', () => {
  for (const [chave, nome] of [
    ['12345678909', 'Lia'],
    ['7d9f2a1c-3b4e-4f5a-8c6d-0e1f2a3b4c5d', 'Fernando'],
    [`${'a'.repeat(65)}@exemplo.com`, 'Maria da Conceição Aparecida'],
  ])
    assert.match(qrSvg(pixCode(chave, nome, 1234567), 'QR do pix'), /^<svg [^>]*aria-label="QR do pix"/);
});
