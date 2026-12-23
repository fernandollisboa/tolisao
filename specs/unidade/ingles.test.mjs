// o inglês (en.js): toda frase que o app diz tem a dela, nenhuma sobra, e os valores vão e voltam no formato certo.
// As frases saem do próprio app.js, de cada diz('…') e diz`…`, e do que já vem escrito no index.html
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { doApp } from './_recorte.mjs';

const le = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', '..', f), 'utf8');
const window = {};
vm.runInThisContext(`(function (window) {${le('en.js')}\n})`, { filename: 'en.js' })(window);
// em maiúscula, as listas que cada língua tem a sua (EXEMPLOS_ANO): não são frase por frase
const TUDO = window.TEXTOS_EN,
  ehLista = (chave) => /^[A-Z_]+$/.test(chave) && typeof TUDO[chave] !== 'string',
  EN = Object.fromEntries(Object.entries(TUDO).filter(([k]) => !ehLista(k)));

/** onde acaba o texto que abre em `i` (aspas ou crase), pulando o que tem dentro de cada ${} */
const fecha = (js, i) => {
  const aspas = js[i];
  for (i++; js[i] !== aspas; i++) {
    if (js[i] === '\\') i++;
    else if (aspas === '`' && js.startsWith('${', i)) i = fechaValor(js, i + 2);
  }
  return i;
};
/** onde acaba o ${ que abriu logo antes de `i` */
const fechaValor = (js, i) => {
  for (; js[i] !== '}'; i++) {
    if ('\'"`'.includes(js[i])) i = fecha(js, i);
    else if (js[i] === '{') i = fechaValor(js, i + 1);
  }
  return i;
};
/** as chaves de cada diz do arquivo: diz('…'), as duas pontas de diz(x ? '…' : '…') ficam com o diz de cada uma */
const frasesDo = (js) =>
  [...js.matchAll(/\bdiz(\(\s*)?(?=['"`])/g)].map((m) => {
    const ini = m.index + m[0].length,
      fim = fecha(js, ini);
    if (js[ini] !== '`') return vm.runInThisContext(js.slice(ini, fim + 1));
    let chave = '';
    for (let i = ini + 1; i < fim; i++) {
      if (js.startsWith('${', i)) {
        chave += '{}';
        i = fechaValor(js, i + 2);
      } else if (js[i] === '\\') chave += js[i] + js[++i];
      else chave += js[i];
    }
    return vm.runInThisContext('`' + chave.replaceAll('${', '\\${') + '`');
  });
/** o que o index.html já traz escrito e a pessoa vê (ou o leitor de tela lê) */
const frasesDoHtml = () => {
  // só o <title> e o corpo até o último pedaço da tela: o que vem depois (e o resto do <head>) é script
  const html = le('index.html'),
    entre = (de, ate) => html.slice(html.indexOf(de), html.indexOf(ate));
  return [
    ...(entre('<title>', '<meta name="description"') + entre('<body>', '<div id="toast"')).matchAll(
      />([^<>]+)(?=<)|\s(?:title|aria-label|placeholder)="([^"]+)"/g,
    ),
  ]
    .map((m) => (m[1] ?? m[2]).trim())
    .filter((f) => /\p{L}{2}|\d,\d/u.test(f));
};
// frases que o app monta por nome (diz(nome)): o tema do pé da nota
const PELO_NOME = ['papel', 'neon', 'grafite', 'celular'];

test('toda frase do app tem a dela em inglês', () => {
  const usadas = [...frasesDo(le('app.js')), ...frasesDoHtml(), ...PELO_NOME];
  assert.ok(usadas.length > 30, 'achei frase de menos: o jeito de escrever o diz mudou?');
  assert.deepEqual([...new Set(usadas)].filter((f) => !(f in EN)), []);
});

test('nenhuma frase do en.js sobrou, e cada uma usa os mesmos valores', () => {
  const usadas = new Set([...frasesDo(le('app.js')), ...frasesDoHtml(), ...PELO_NOME]);
  assert.deepEqual(Object.keys(EN).filter((f) => !usadas.has(f)), []);
  const lacunas = (f) => f.split('{}').length - 1;
  assert.deepEqual(
    Object.entries(EN).filter(([pt, en]) => (typeof en === 'string' ? lacunas(en) : en.length) !== lacunas(pt)),
    [],
  );
});

/** as mesmas funções do app, com o aparelho em inglês */
const emIngles = (nomes, ...resto) => {
  globalThis.TEXTOS_EN = TUDO;
  try {
    return doApp(nomes, ...resto);
  } finally {
    delete globalThis.TEXTOS_EN;
  }
};

test('em inglês o valor vai sem moeda, com ponto nos centavos, e volta igual', () => {
  const nomes = ['CURRENCY', 'reais', 'comSifrao', 'valorHtml', 'lerCentavos'],
    en = emIngles(nomes),
    pt = doApp(nomes);
  for (const [cents, ingles, portugues] of [
    [5, '0.05', '0,05'],
    [1250, '12.50', '12,50'],
    [123456789, '1,234,567.89', '1.234.567,89'],
  ]) {
    assert.equal(en.comSifrao(cents), ingles);
    assert.equal(en.lerCentavos(ingles), cents);
    assert.equal(en.valorHtml(cents), `<span class="num">${ingles}</span>`);
    assert.equal(pt.comSifrao(cents), `R$\u00a0${portugues}`);
    assert.equal(pt.lerCentavos(portugues), cents);
    assert.equal(pt.valorHtml(cents), `<span class="cur">R$</span><span class="num">${portugues}</span>`);
  }
});

test('a data de cada evento, nas duas línguas', () => {
  const DIA = 86400000,
    nomes = ['diasDesde', 'quando'],
    en = emIngles(nomes),
    pt = doApp(nomes);
  for (const [dias, ingles, portugues] of [
    [0, 'just now', 'agora'],
    [1, 'yesterday', 'ontem'],
    [3, '3 days ago', 'há 3 dias'],
    [8, 'a week ago', 'há 1 semana'],
    [15, '2 weeks ago', 'há 2 semanas'],
  ]) {
    assert.equal(en.quando(Date.now() - dias * DIA), ingles);
    assert.equal(pt.quando(Date.now() - dias * DIA), portugues);
  }
  assert.equal(en.quando(new Date(2020, 2, 10).getTime()), 'in March 2020');
  assert.equal(pt.quando(new Date(2020, 2, 10).getTime()), 'em março de 2020');
});

test('frase sem inglês sai em português, com os valores no lugar', () => {
  const { diz } = emIngles(['diz']);
  assert.equal(diz`isso ainda não tem ${'inglês'}, ${2}`, 'isso ainda não tem inglês, 2');
  assert.equal(diz`há ${3} dias`, '3 days ago');
  assert.equal(doApp(['diz']).diz`há ${3} dias`, 'há 3 dias');
});
