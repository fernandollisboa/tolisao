// o mundo de mentira da API: o KV, o Firebase, o serviço de push e o Google, mais um celular com digital.
// Serve aos dois tipos de teste: o node --test (test/*.test.mjs) e o cucumber (specs/passos/_mundo.cjs).
// Nenhum teste fala com a rede: um fetch não previsto lança erro de propósito.
// O Firebase tem dois jeitos: `sala`, uma sala só, pra quem lê (o aviso, o cron); e `firebase`, o banco falso do site
// (specs/_banco.cjs, com as regras de verdade e o if-match), pra quem grava (o MCP).

const SALA = 'a'.repeat(64);
const ORIGEM = 'https://tolisa.com.br';
const PUSH = 'https://push.exemplo.com/envio/';
const DIA = 86400 * 1000;

const pessoaId = (nome) => nome.toLowerCase();
/** o tok de cada pessoa: 16 a 64 letras e números, o que o app sorteia */
const tokDe = (id) => `tokde${id}`.padEnd(16, '0');
const OUTRO_TOK = 'outrotok12345678';
const sub = (n = 1) => ({ endpoint: `${PUSH}${n}`, keys: { p256dh: 'BOa_-1', auth: 'xyz' } });

/** KV em memória com o jeitão do da Cloudflare, contando as gravações (o plano grátis dá 1000 por dia) */
function kvFalso() {
  const m = new Map();
  return {
    m,
    gravacoes: 0,
    async get(k) {
      return m.has(k) ? m.get(k).v : null;
    },
    async put(k, v, o = {}) {
      this.gravacoes++;
      m.set(k, { v, metadata: o.metadata, ttl: o.expirationTtl });
    },
    async delete(k) {
      m.delete(k);
    },
    async list({ prefix }) {
      const keys = [...m].filter(([k]) => k.startsWith(prefix)).map(([name, { metadata }]) => ({ name, metadata }));
      return { keys, list_complete: true };
    },
    /** põe sem contar como gravação do app (é o teste montando o estado) */
    poe(k, v) {
      m.set(k, { v });
    },
  };
}

/** a chave VAPID de verdade (P-256), uma vez só */
let vapid;
async function chavesVapid() {
  vapid ||= (async () => {
    const { b64url } = await import('../src/vapid.js');
    const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', par.privateKey);
    return {
      VAPID_PRIVATE: JSON.stringify({ kty, crv, x, y, d }),
      VAPID_PUBLIC: b64url(await crypto.subtle.exportKey('raw', par.publicKey)),
    };
  })();
  return vapid;
}

/** uma conta de serviço com chave RSA de verdade, pra assinatura passar pelo WebCrypto */
let contaDeServico;
const contaDeServicoJson = () =>
  (contaDeServico ||= (async () => {
    const par = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    );
    const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', par.privateKey)).toString('base64');
    const pem = `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
    return JSON.stringify({ client_email: 'dono@projeto.iam.gserviceaccount.com', private_key: pem });
  })());

class Mundo {
  constructor() {
    this.sala = { name: 'churras', people: [], expenses: [] }; // o evento que o Firebase de mentira devolve
    this.enviados = []; // os pushes que chegaram no serviço de push
    this.pedidos = []; // tudo que a API pediu pra fora (Google, Firebase)
    this.lidas = 0; // quantas vezes a API leu uma sala no Firebase
    this.statusPush = 201;
    this.banco = {}; // visitas/<dia> do Firebase de mentira
    this.agora = Date.now();
    this.agoraFixo = false; // "hoje é 2026-04-01": o relógio que o teste escolheu
    this.resposta = null;
  }

  async liga() {
    this.api = (await import('../src/index.js')).default;
    this.env = {
      KV: kvFalso(),
      FIREBASE_DB: 'https://banco.exemplo.com',
      DIGITAL_ORIGENS: `${ORIGEM}, http://localhost:8000`,
      ...(await chavesVapid()),
    };
    (await import('../src/visitas.js')).esqueceToken();
    this.fetchOriginal = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
      const u = String(url);
      this.pedidos.push({ url: u, init });
      if (u.startsWith(`${this.env.FIREBASE_DB}/rooms/`)) {
        if (this.firebase) return this.noFirebase(u.slice(this.env.FIREBASE_DB.length), init);
        this.lidas++;
        if (this.bancoFora) return new Response('fora', { status: 503 });
        return Response.json(this.sala);
      }
      if (u.startsWith(PUSH)) {
        this.enviados.push({ url: u, headers: init.headers, body: init.body });
        return new Response(null, { status: this.statusPush });
      }
      if (u.startsWith('https://oauth2.googleapis.com/token'))
        return new Response(JSON.stringify({ access_token: 'tok-google', expires_in: 3600 }));
      if (u.startsWith(`${this.env.FIREBASE_DB}/visitas.json?`)) return new Response(JSON.stringify(this.banco));
      throw new Error(`fetch inesperado: ${u}`);
    };
    return this;
  }

  /** o pedido no banco falso do site, com o que o teste quiser fazer no meio (`antesDeGravar`) */
  async noFirebase(caminho, init) {
    const m = init.method || 'GET';
    if (m === 'PUT') await this.antesDeGravar?.();
    if (this.bancoFora) return new Response('fora', { status: 503 });
    const cab = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const r = await this.firebase.responde(m, caminho, cab, init.body);
    if (m === 'PUT' && this.respostaSePerde) {
      this.respostaSePerde = false;
      throw new Error('a rede caiu depois de gravar');
    }
    const semCorpo = r.corpo === undefined;
    return new Response(semCorpo ? null : JSON.stringify(r.corpo), { status: r.status, headers: r.cabecalhos });
  }

  desliga() {
    if (this.fetchOriginal) globalThis.fetch = this.fetchOriginal;
  }

  /** um pedido à API; guarda a resposta em this.resposta */
  async pede(caminho, { metodo = 'POST', corpo, origem = ORIGEM } = {}) {
    const r = await this.api.fetch(
      new Request(`https://api.exemplo.com${caminho}`, {
        method: metodo,
        headers: { ...(origem ? { Origin: origem } : {}), 'Content-Type': 'application/json' },
        body: corpo === undefined ? undefined : typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
      }),
      this.env,
    );
    const texto = await r.text();
    let json = null;
    try {
      json = JSON.parse(texto);
    } catch {}
    return (this.resposta = { status: r.status, headers: r.headers, corpo: json, texto });
  }

  /** o aparelho `n` de `pessoa` se inscreve no aviso */
  inscreve(pessoa, n, tok = tokDe(pessoa), sala = SALA) {
    return this.pede('/inscreve', { corpo: { sala, pessoa, sub: sub(n), tok } });
  }

  /** a inscrição do aparelho `n` de `pessoa` passa a ser de `dias` atrás (a inscrição guarda quando foi feita) */
  envelhece(pessoa, n, dias) {
    for (const [k, x] of this.env.KV.m)
      if (k.startsWith(`sub:${SALA}:${pessoa}:`) && x.metadata?.endpoint === `${PUSH}${n}`)
        x.metadata = { ...x.metadata, em: this.agora - dias * DIA };
  }

  /** os aparelhos (pelo número) que estão inscritos no aviso de `pessoa` */
  async aparelhos(pessoa) {
    const { keys } = await this.env.KV.list({ prefix: `sub:${SALA}:${pessoa}:` });
    return keys.map((k) => +k.metadata.endpoint.slice(PUSH.length)).sort((a, b) => a - b);
  }

  /** os aparelhos (pelo número) que receberam push, em ordem */
  avisados() {
    return this.enviados.map((e) => +e.url.slice(PUSH.length)).sort((a, b) => a - b);
  }

  /** roda o cron; com "hoje é …" escolhido, chama o lembra() direto com o relógio dele */
  async cron() {
    this.gravacoesAntes = this.env.KV.gravacoes;
    if (this.agoraFixo) {
      const { lembra } = await import('../src/index.js');
      return (this.lembrados = await lembra(this.env, this.agora));
    }
    return (this.lembrados = await new Promise((ok) => this.api.scheduled({}, this.env, { waitUntil: ok })));
  }

  /** o instante de "há 8 dias", "há 1 segundo" ou de uma data (meio-dia em Brasília) @param {string} q */
  instante(q) {
    const m = q.match(/^há (\d+) (segundos?|minutos?|dias?)$/);
    if (m) return this.agora - +m[1] * { s: 1000, m: 60_000, d: DIA }[m[2][0]];
    return brasilia(q);
  }
}

/** "2026-03-01" é meio-dia em Brasília; "2026-03-01 22:00" é a hora dita @param {string} d */
function brasilia(d) {
  const [dia, hora = '12:00'] = d.split(' ');
  return Date.parse(`${dia}T${hora}:00-03:00`);
}
/** a meia-noite UTC do dia (aaaa-mm-dd), que é como a API conta o dia de Brasília */
const diaUtc = (d) => Date.parse(`${d}T00:00:00Z`);

/** um evento parado: a Ana pagou `valor` dividido com a Bia, e ninguém mexe há `dias` dias */
function eventoParado(agora, valor, dias) {
  const at = agora - dias * DIA;
  return {
    name: 'churras',
    updatedAt: at,
    people: [
      { id: 'ana', name: 'Ana' },
      { id: 'bia', name: 'Bia' },
    ],
    expenses: [{ id: 'g1', amount: valor, payer: 'ana', among: ['ana', 'bia'], at }],
  };
}

// ---------- o celular com digital: uma passkey de mentira feita com o WebCrypto, que assina como o celular ----------
const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

/** r||s (o que o WebCrypto devolve) → DER (o que o autenticador manda) */
function cruPraDer(cru) {
  const inteiro = (v) => {
    let i = 0;
    while (i < v.length - 1 && v[i] === 0) i++;
    v = v.subarray(i);
    if (v[0] & 0x80) v = Uint8Array.from([0, ...v]);
    return [0x02, v.length, ...v];
  };
  const corpo = [...inteiro(cru.subarray(0, 32)), ...inteiro(cru.subarray(32))];
  return Uint8Array.from([0x30, corpo.length, ...corpo]);
}

/** um celular com digital: cria a passkey e assina, com o que der pra estragar de propósito */
async function celular() {
  const { b64 } = await import('../src/digital.js');
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const id = b64(crypto.getRandomValues(new Uint8Array(16)));
  const autenticador = async ({ rpId = 'tolisa.com.br', presente = true, conta = 0 } = {}) => {
    const a = new Uint8Array(37);
    a.set(await sha(rpId));
    a[32] = (presente ? 0x01 : 0) | 0x04;
    new DataView(a.buffer).setUint32(33, conta);
    return a;
  };
  const dados = (tipo, d, origem = ORIGEM) =>
    new TextEncoder().encode(JSON.stringify({ type: tipo, challenge: d, origin: origem, crossOrigin: false }));
  return {
    id,
    /** o que o app manda no "guardar com a digital" da primeira vez */
    async cria(d, o = {}) {
      return {
        id,
        chave: b64(await crypto.subtle.exportKey('spki', par.publicKey)),
        alg: -7,
        dados: b64(dados('webauthn.create', d, o.origem)),
        autenticador: b64(await autenticador(o)),
      };
    },
    /** o que o app manda no "entrar com a digital" */
    async assina(d, o = {}) {
      const cd = dados('webauthn.get', d, o.origem),
        a = await autenticador(o);
      const msg = new Uint8Array([...a, ...new Uint8Array(await crypto.subtle.digest('SHA-256', cd))]);
      const cru = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, par.privateKey, msg));
      return { id, dados: b64(cd), autenticador: b64(a), assinatura: b64(cruPraDer(cru)) };
    },
  };
}

module.exports = {
  SALA,
  ORIGEM,
  PUSH,
  DIA,
  OUTRO_TOK,
  Mundo,
  pessoaId,
  tokDe,
  sub,
  brasilia,
  diaUtc,
  eventoParado,
  contaDeServicoJson,
  celular,
  cruPraDer,
};
