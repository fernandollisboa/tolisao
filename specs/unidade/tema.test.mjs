// o tema e a cor de cada um: o natal é o padrão de 1º de novembro até o dia de Reis (no app.js e no <script> do <head>
// do index.html, que pinta antes do CSS), a diva deseja boas festas no dia, e ninguém da turma divide cor
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { doApp } from './_recorte.mjs';

/** o relógio do aparelho parado em `dia` (meio-dia de Brasília, longe da virada) */
const relogio = (dia) => {
  const agora = typeof dia === 'number' ? dia : Date.parse(`${dia}T12:00:00-03:00`);
  return `const Date = class extends globalThis.Date { constructor(...a) { super(...(a.length ? a : [${agora}])); } static now() { return ${agora}; } };`;
};
const doHead = (agora) => {
  // o <script> em linha que põe o data-tema: do <script> antes dele até o </script> depois
  const html = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'index.html'), 'utf8'),
    meio = html.indexOf("setAttribute('data-tema'"),
    script = html.slice(html.lastIndexOf('<script>', meio) + '<script>'.length, html.indexOf('</script>', meio));
  const tema = {};
  vm.runInNewContext(relogio(agora) + script, {
    localStorage: { getItem: () => null },
    matchMedia: () => ({ matches: false }),
    document: { documentElement: { setAttribute: (k, v) => (tema[k] = v) }, querySelector: () => null },
  });
  return tema['data-tema'] || '';
};

test('quem nunca escolheu fica no natal de 1º de novembro até o dia de Reis', () => {
  const meiaNoite = (a, m, d) => new Date(a, m - 1, d).getTime();
  for (const [agora, tema] of [
    [meiaNoite(2026, 11, 1) - 1, ''],
    [meiaNoite(2026, 11, 1), 'natal'],
    [meiaNoite(2026, 12, 25), 'natal'],
    [meiaNoite(2027, 1, 7) - 1, 'natal'],
    [meiaNoite(2027, 1, 7), ''],
  ]) {
    const quando = new Date(agora).toString();
    assert.equal(doApp(['NATAL', 'TEMA'], relogio(agora)).TEMA, tema, `app.js, ${quando}`);
    assert.equal(doHead(agora), tema, `o <head> do index.html, ${quando}`);
  }
});

test('no natal, a diva deseja boas festas no dia', () => {
  const subtitulo = (dia, saldo) =>
    doApp(['diaDeFesta', 'anoNovo', 'subtitulo'], relogio(dia) + 'const natal = () => true;').subtitulo(true, saldo);
  for (const [dia, frase] of [
    ['2026-12-23', 'pra quem eu devo, noel?'],
    ['2026-12-24', 'feliz natal, devo a quem?'],
    ['2026-12-25', 'feliz natal, devo a quem?'],
    ['2026-12-26', 'pra quem eu devo, noel?'],
    ['2026-12-31', 'feliz 2027, devo a quem?'],
    ['2027-01-01', 'feliz 2027, devo a quem?'],
    ['2027-01-02', 'pra quem eu devo, noel?'],
  ])
    assert.equal(subtitulo(dia, -100), frase, dia);
  assert.equal(subtitulo('2026-12-25', 100), 'feliz natal, quem me deve?');
  assert.equal(subtitulo('2026-12-31', 0), 'feliz 2027, tô quite!');
});

test('ninguém divide cor, por maior que seja a turma, no claro e no escuro', () => {
  for (const escuro of [false, true]) {
    const { corDe } = doApp(['PALETTE', 'PALETTE_ESCURO', 'matiz', 'corDe'], `const temEscuro = () => ${escuro};`);
    const cores = Array.from({ length: 100 }, (_, i) => corDe(i));
    assert.equal(new Set(cores).size, cores.length, escuro ? 'escuro' : 'claro');
  }
});
