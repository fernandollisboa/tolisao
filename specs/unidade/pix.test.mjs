// o pix copia e cola (BR Code) e a chave: o banco do outro lado só aceita o código se o CRC bater
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const app = doApp(['crc16', 'tlv', 'pixCode', 'validPixKey', 'celularPix', 'cpfPix', 'cpfValido', 'ehCpf']);

test('o CRC é o do BR Code (CRC-16/CCITT-FALSE)', () => {
  assert.equal(app.crc16('123456789'), '29B1');
  // o exemplo do manual do BR Code do Banco Central
  const manual =
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
  assert.equal(app.crc16(manual), '1D3D');
});

test('o código leva a chave, o valor e o nome sem acento, e fecha com o CRC', () => {
  assert.equal(
    app.pixCode('+5571987654321', 'José', 1050),
    '00020126360014br.gov.bcb.pix0114+5571987654321520400005303986540510.505802BR5904JOSE6006BRASIL62070503***63040492',
  );
  const c = app.pixCode('eu@exemplo.com', 'Maria da Conceição Aparecida dos Santos', 123456);
  assert.match(c, /5925MARIA DA CONCEICAO APAREC6006/, 'o nome corta em 25');
  assert.match(c, /54071234\.56/);
  assert.equal(c.slice(-4), app.crc16(c.slice(0, -4)));
  assert.match(app.pixCode('eu@exemplo.com', '😳', 100), /5909RECEBEDOR/, 'nome sem letra vira RECEBEDOR');
});

test('a chave pix: celular vira +55, CPF só se o dígito fecha, e-mail e aleatória em minúscula', () => {
  const casos = [
    ['(71) 98765-4321', '+5571987654321'],
    ['(83) 99999-8888', '+5583999998888'],
    ['+55 83 99999-8888', '+5583999998888'],
    ['Fernando@Exemplo.com', 'fernando@exemplo.com'],
    ['7D9F2A1C-3B4E-4F5A-8C6D-0E1F2A3B4C5D', '7d9f2a1c-3b4e-4f5a-8c6d-0e1f2a3b4c5d'],
    ['123.456.789-09', '12345678909'],
    ['123.456.789-00', null], // CPF que não fecha
    ['(83) 3222-1234', null], // fixo
    ['fernando@exemplo', null], // e-mail sem o ponto
    ['+55 71 98765-4321', '+5571987654321'],
    ['Eu@Exemplo.com', 'eu@exemplo.com'],
    ['123E4567-E89B-12D3-A456-426614174000', '123e4567-e89b-12d3-a456-426614174000'],
    ['529.982.247-25', '52998224725'],
    ['52998224725', '52998224725'], // 11 números que fecham o CPF: vale o CPF (celular, com o +55)
    ['529.982.247-24', null],
    ['111.111.111-11', null],
    ['71 8765-4321', null], // fixo não é chave
    ['pix@', null],
  ];
  for (const [entra, sai] of casos) assert.equal(app.validPixKey(entra), sai, entra);
});
