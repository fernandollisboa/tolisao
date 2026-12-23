// as funções puras do app.js e do sw.js, recortadas do arquivo e rodadas aqui, sem navegador e sem mexer neles.
// O app.js é um IIFE só (sem módulo, por causa do ?v= e da CSP): daqui se pega cada declaração pelo nome, no nível
// do IIFE (`function nome(` ou `const nome =`, com 2 espaços, que o prettier garante), até a próxima declaração.
// O resto do arquivo vira linha em branco: o número da linha no erro é o do app.js de verdade.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const raiz = path.join(import.meta.dirname, '..', '..');
const le = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

/** recorta do app.js as declarações pedidas e devolve um objeto com elas. O que elas usam da página (o estado, a tela)
 *  vem no `antes`, um pedaço de JS que roda junto; `devolve` são os nomes dele que também saem no objeto */
export function doApp(nomes, antes = '', devolve = []) {
  const chave = JSON.stringify([nomes, antes, devolve]);
  if (!feitos.has(chave)) feitos.set(chave, recorta(nomes, antes, devolve));
  // no contexto daqui, não num vm novo: objeto de outro contexto tem outro Object.prototype e o deepStrictEqual recusa.
  // Cada chamada roda de novo: são outras funções, com outro estado
  return feitos.get(chave).runInThisContext();
}
/** o recorte pronto pra rodar: o teste que abre muitos aparelhos não recorta o arquivo inteiro em cada um */
const feitos = new Map();
function recorta(nomes, antes, devolve) {
  const linhas = le('app.js').split('\n'),
    fica = new Array(linhas.length).fill(false),
    todos = [...nomes];
  // quase toda função fala com a pessoa: o diz, o R$ em html e o "3 pessoas" vêm junto sem ninguém pedir. O português é o de sempre;
  // com um globalThis.TEXTOS_EN (o ingles.test.mjs põe), o recorte sai em inglês
  antes = `const EN = globalThis.TEXTOS_EN || null, LOCALE = EN ? 'en-GB' : 'pt-BR';${antes}`;
  for (let k = 0; k < todos.length; k++) {
    const nome = todos[k];
    const ini = linhas.findIndex((l) => new RegExp(`^  (?:async )?(?:function ${nome}\\(|const ${nome} =)`).test(l));
    if (ini < 0) throw new Error(`não achei ${nome} no app.js`);
    // a declaração vai até a próxima linha que abre outra coisa no nível do IIFE (fecha-chave e fecha-parêntese são dela)
    let fim = ini + 1;
    while (fim < linhas.length && !/^ {2}[^\s}\])]/.test(linhas[fim])) fim++;
    for (let i = ini; i < fim; i++) fica[i] = true;
    for (const junto of ['diz', 'CIFRA', 'quantos'])
      if (!todos.includes(junto) && new RegExp(`\\b${junto}\\b`).test(linhas.slice(ini, fim).join('\n'))) todos.push(junto);
  }
  const codigo = linhas.map((l, i) => (fica[i] ? l : ''));
  codigo[0] = `(() => {${antes.replace(/\n/g, ' ')}`; // numa linha só, pro número da linha continuar certo
  codigo.push(`return { ${[...nomes, ...devolve].join(', ')} };`, '})()');
  return new vm.Script(codigo.join('\n'), { filename: path.join(raiz, 'app.js') });
}

/** o sw.js inteiro, com um `self` de mentira (no topo ele só registra os eventos), e as funções da conta. Quem testa o
 *  texto do aviso passa a `sala` que o banco devolve: a novidade() lê ela e escreve na gaveta, que aqui não guarda nada */
export function doSw(sala = null) {
  const self = { addEventListener() {} };
  const nada = {};
  const loja = { put: () => nada, get: () => nada },
    db = { close() {}, transaction: () => { const t = { objectStore: () => loja }; queueMicrotask(() => t.oncomplete()); return t; } };
  const indexedDB = { open: () => { const p = { result: db }; queueMicrotask(() => p.onsuccess()); return p; } };
  const fetch = async () => ({ ok: true, json: async () => sala });
  const f = vm.runInThisContext(
    `(function (self, indexedDB, fetch) {${le('sw.js')}\nreturn { acerto, partesDe, semMigalha, ultimoNiver, novidade, emIngles: (sim) => { ingles = sim; } };\n})`,
    {
      filename: path.join(raiz, 'sw.js'),
    },
  );
  return f(self, indexedDB, fetch);
}

/** as regras do banco, pra conferir o clean() contra o .validate */
export const regras = () => JSON.parse(le('database.rules.json'));
