// o service worker: a página vem da rede primeiro, com prazo e cache de reserva; o arquivo de uma versão já guardada
// sai do cache; imagem e fonte saem da cópia e a rede atualiza por trás. A cópia pro cache tem que sair antes de o
// navegador começar a ler a resposta, senão "Response body is already used".
// O sw.js roda num vm com caches, fetch e relógio falsos (o relógio dele anda 100x mais rápido)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const src = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'sw.js'), 'utf8');

/** cache falso: um Map de URL pra resposta, com o mesmo put/keys/delete do de verdade */
function cacheFalso(ordem, guardado = new Map()) {
  return {
    guardado,
    put: (k, r) => {
      ordem.push('guarda');
      guardado.set(k.url, r);
      return Promise.resolve();
    },
    keys: () => Promise.resolve([...guardado.keys()].map((url) => ({ url }))),
    delete: (k) => Promise.resolve(guardado.delete(k.url)),
  };
}

/** um pedido ao sw.js. `lenta`: a rede responde em `demora` ms do relógio do service worker (10 s por padrão, bem
 *  depois de qualquer prazo). Devolve a ordem (copia, guarda, lê), a resposta, o cache, o que ele espera por trás e
 *  quantas vezes foi à rede */
function busca({
  mode = 'no-cors',
  ok = true,
  atrasoCache = 15,
  url = 'http://localhost/app.js?v=1',
  guardado,
  offline = false,
  lenta = false,
  demora = 10000,
  foiPara,
} = {}) {
  const ordem = [],
    esperas = [];
  let aoBuscar,
    redes = 0;
  const cache = cacheFalso(ordem, guardado);
  const semQuery = (u) => u.split('?')[0];
  const sandbox = {
    self: {
      addEventListener: (nome, fn) => {
        if (nome === 'fetch') aoBuscar = fn;
      },
    },
    caches: {
      open: () => new Promise((r) => setTimeout(() => r(cache), atrasoCache)),
      match: (req, op) =>
        Promise.resolve(
          [...cache.guardado].find(([k]) =>
            op && op.ignoreSearch ? semQuery(k) === semQuery(req.url) : k === req.url,
          )?.[1],
        ),
    },
    fetch: () => {
      redes++;
      if (offline) return Promise.reject(new TypeError('offline'));
      const r = {
        ok,
        versao: url,
        redirected: !!foiPara,
        url: foiPara || url,
        clone() {
          ordem.push('copia');
          return { ok, versao: url };
        },
      };
      return lenta ? new Promise((v) => setTimeout(() => v(r), demora / 100)) : Promise.resolve(r);
    },
    setTimeout: (f, ms) => setTimeout(f, ms / 100),
    clearTimeout,
    Request: class {
      constructor(url, op) {
        this.url = url;
        Object.assign(this, op || {});
      }
    },
    Response: { redirect: (para) => ({ redirecionaPra: para }) },
    URL,
    location: { origin: 'http://localhost' },
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  let resposta;
  aoBuscar({
    request: { url, method: 'GET', mode },
    respondWith: (p) => {
      resposta = p;
    },
    waitUntil: (p) => {
      esperas.push(p);
    },
  });
  const depois = Promise.all(esperas);
  return resposta.then((r) => {
    ordem.push('lê');
    return new Promise((v) =>
      setTimeout(
        () => v({ ordem, resposta: r, cache: cache.guardado, depois, redes: () => redes }),
        lenta ? 0 : atrasoCache + 20,
      ),
    );
  });
}

const ARQUIVO = 'http://localhost/app.js?v=1',
  IMAGEM = 'http://localhost/diva.png',
  PAGINA = 'http://localhost/';

test('página e arquivo copiam a resposta antes de o navegador ler, e guardam a cópia', async () => {
  for (const mode of ['no-cors', 'navigate']) {
    const { ordem } = await busca({ mode });
    assert.ok(ordem.includes('copia'), mode);
    assert.ok(ordem.indexOf('copia') < ordem.indexOf('lê'), `${mode}: ${ordem}`);
    assert.ok(ordem.includes('guarda'), mode);
  }
});

test('página que o servidor manda pra outro endereço (/en pra /en/) redireciona, e não vai pro cache', async () => {
  const r = await busca({ url: 'http://localhost/en', mode: 'navigate', foiPara: 'http://localhost/en/' });
  assert.deepEqual({ ...r.resposta }, { redirecionaPra: 'http://localhost/en/' });
  assert.equal(r.cache.size, 0);
});

test('resposta com erro não vai pro cache', async () => {
  assert.deepEqual((await busca({ ok: false })).ordem, ['lê']);
});

test('a versão nova do arquivo substitui a velha no cache, e abre sem rede', async () => {
  // o cache como quem usa muito deixa: o app.js e o style.css de um deploy antigo e a página
  const guardado = new Map([
    ['http://localhost/app.js?v=velho', { versao: 'velho' }],
    ['http://localhost/style.css?v=velho', { versao: 'velho' }],
    [PAGINA, { versao: 'página' }],
  ]);
  const { cache } = await busca({ url: 'http://localhost/app.js?v=novo', guardado });
  assert.deepEqual(
    [...cache.keys()].filter((k) => k.includes('/app.js')),
    ['http://localhost/app.js?v=novo'],
  );
  assert.ok(cache.has('http://localhost/style.css?v=velho') && cache.has(PAGINA), 'os outros continuam');
  const semRede = await busca({ url: 'http://localhost/app.js?v=novo', guardado: cache, offline: true });
  assert.equal(semRede.resposta?.versao, 'http://localhost/app.js?v=novo');
});

test('arquivo de uma versão já guardada abre da cópia, sem perguntar pra rede', async () => {
  const r = await busca({ guardado: new Map([[ARQUIVO, { versao: 'cópia' }]]), lenta: true });
  assert.equal(r.resposta.versao, 'cópia');
  assert.equal(r.redes(), 0);
});

test('com sinal ruim, a imagem guardada abre na hora e a rede atualiza a cópia', async () => {
  const r = await busca({ url: IMAGEM, guardado: new Map([[IMAGEM, { versao: 'cópia' }]]), lenta: true });
  assert.equal(r.resposta.versao, 'cópia');
  await r.depois;
  assert.equal(r.cache.get(IMAGEM).versao, IMAGEM);
});

test('com sinal ruim, a página guardada abre sem esperar 2 segundos pela rede', async () => {
  const r = await busca({
    url: PAGINA,
    mode: 'navigate',
    guardado: new Map([[PAGINA, { versao: 'cópia' }]]),
    lenta: true,
    demora: 2000,
  });
  assert.equal(r.resposta.versao, 'cópia');
});

test('sem cópia, ou com cópia de outra versão, a rede lenta ainda abre o arquivo', async () => {
  // a página nova pede o app.js da versão dela: o de outro deploy com o style.css deste quebra a tela
  for (const guardado of [undefined, new Map([['http://localhost/app.js?v=0', { versao: 'cópia' }]])]) {
    const r = await busca({ guardado, lenta: true });
    assert.equal(r.resposta.versao, ARQUIVO);
  }
});
