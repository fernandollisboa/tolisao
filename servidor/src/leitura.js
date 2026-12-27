// o código pessoal de "Meus eventos": um segredo SÓ DE LEITURA pra ver, fora do app (o widget do Claude, o MCP), os
// eventos de um aparelho, quem me deve e o que eu devo. Quem cria é o app; aqui ninguém anota, paga nem vê pix com ele.
//
//   POST /leitura/guarda { codigo, tok, eventos: [{ sala, me }], novo? }  → cria (novo) ou troca a lista
//   POST /leitura/apaga  { codigo, tok }                                  → cancela
//   GET  /meus-eventos   (Authorization: Bearer <codigo>, ou ?codigo=)    → a conta, em JSON
//   e a ferramenta meus_eventos do MCP (mcp.js)
//
// O `codigo` só lê. Trocar a lista ou cancelar pede o `tok`, que não sai do aparelho.
// KV:
//   leitura:<sha-256 do codigo>   { tok: sha-256, eventos: [{ sala, me }], em }, ou { fim } por um dia depois de cancelar
//
// Nem o código nem o link dos eventos ficam guardados: só o id da sala (o sha-256 do código do evento) e quem eu sou
// nela. O nome, a gente e a conta se leem no Firebase na hora: renomear ou anotar não precisa avisar aqui.
// Gasta: guardar, 1 leitura e 1 gravação do KV (o app só manda quando a lista muda, ou uma vez por mês); ler, 1 leitura
// do KV e 1 fetch por evento, até MAX_EVENTOS (o plano grátis dá 50 por execução).

import { limpa, saldos, acerto } from './conta.js';

const CODIGO = /^[a-z0-9]{32}$/;
const SALA = /^[0-9a-f]{64}$/;
const ID = /^[a-z0-9]{1,32}$/;
export const MAX_EVENTOS = 40; // o MAX_NO_CODIGO do app.js
const PRAZO_S = 180 * 86400; // o app renova todo mês: aparelho perdido ou limpo, o código some sozinho em 6 meses
const FIM_S = 86400;
const REDE_MS = 8000;
/** texto no formato: um array de um item só também passaria no .test() @param {RegExp} re @param {any} v */
const eh = (re, v) => typeof v === 'string' && re.test(v);
const GENTE_MAX = 100;

/** @param {string} s */
async function sha(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const chaveDe = async (codigo) => `leitura:${await sha(codigo)}`;
const pega = async (env, chave) => JSON.parse((await env.KV.get(chave)) || 'null');
/** o freio do wrangler.toml; sem ele (nos testes), passa @param {any} env @param {string} key */
const passou = async (env, key) => !env.FREIO || (await env.FREIO.limit({ key })).success;

/** a lista do app no formato certo, sem evento repetido; null se veio torta @param {any} lista */
function limpaLista(lista) {
  if (!Array.isArray(lista) || lista.length > MAX_EVENTOS) return null;
  if (!lista.every((e) => e && eh(SALA, e.sala) && eh(ID, e.me))) return null;
  return [...new Map(lista.map((e) => [e.sala, { sala: e.sala, me: e.me }])).values()];
}

/** @param {any} b @param {any} env @param {(status: number, corpo: any) => Response} json @param {string} ip */
export async function guarda(b, env, json, ip) {
  const eventos = limpaLista(b.eventos);
  if (!eh(CODIGO, b.codigo) || !eh(CODIGO, b.tok) || !eventos) return json(400, { erro: 'pedido torto' });
  if (!(await passou(env, `guarda:${ip}`))) return json(429, { erro: 'calma' });
  const chave = await chaveDe(b.codigo),
    tok = await sha(b.tok),
    antes = await pega(env, chave);
  if (antes && antes.tok !== tok) return json(403, { erro: 'tok não bate' });
  // sem o `novo`, código que não está aqui não nasce: um pedido atrasado não traz de volta o que foi cancelado
  if (antes ? antes.fim : b.novo !== true) return json(404, { erro: 'não tem' });
  await env.KV.put(chave, JSON.stringify({ tok, eventos, em: Date.now() }), { expirationTtl: PRAZO_S });
  return json(antes ? 200 : 201, { eventos: eventos.length });
}

/** cancela: em vez de apagar, marca o fim por um dia, pra um pedido atrasado do app não recriar. O que não está aqui
 * também ganha a marca: o KV demora até um minuto pra mostrar em outro lugar o que acabou de nascer
 * @param {any} b @param {any} env @param {(status: number, corpo: any) => Response} json @param {string} ip */
export async function apaga(b, env, json, ip) {
  if (!eh(CODIGO, b.codigo) || !eh(CODIGO, b.tok)) return json(400, { erro: 'pedido torto' });
  if (!(await passou(env, `guarda:${ip}`))) return json(429, { erro: 'calma' });
  const chave = await chaveDe(b.codigo),
    tok = await sha(b.tok),
    antes = await pega(env, chave);
  if (antes && antes.tok !== tok) return json(403, { erro: 'tok não bate' });
  if (!antes?.fim) await env.KV.put(chave, JSON.stringify({ tok, fim: true }), { expirationTtl: FIM_S });
  return json(200, { ok: true });
}

/** a minha conta num evento; null se ele não existe mais ou se eu saí dele @param {any} sala @param {string} me */
export function minhaConta(sala, me) {
  const eu = sala?.people.find((p) => p.id === me);
  if (!eu) return null;
  const nome = (id) => sala.people.find((p) => p.id === id)?.name ?? '?',
    paga = acerto(sala),
    linhas = (de, quem) =>
      paga
        .filter((t) => t[de] === me)
        .slice(0, GENTE_MAX)
        .map((t) => ({ nome: nome(t[quem]), valor: t.c / 100 }));
  return {
    evento: sala.name || '?',
    eu_sou: eu.name,
    saldo: (saldos(sala).get(me) || 0) / 100,
    me_deve: linhas('pra', 'de'),
    eu_devo_a: linhas('de', 'pra'),
    ultima_mudanca: sala.updatedAt > 0 && sala.updatedAt < 8e15 ? new Date(sala.updatedAt).toISOString() : null,
  };
}

/** tudo que o código mostra, com o status HTTP da resposta
 * @param {any} codigo @param {any} env @returns {Promise<{ status: number, corpo: any }>} */
export async function meusEventos(codigo, env) {
  const c = typeof codigo === 'string' ? codigo.trim().toLowerCase() : '';
  // o torto, o inventado e o cancelado levam a mesma resposta
  const naoVale = { status: 404, corpo: { erro: 'esse código não vale' } };
  if (!CODIGO.test(c)) return naoVale;
  const chave = await chaveDe(c);
  if (!(await passou(env, chave))) return { status: 429, corpo: { erro: 'muitas leituras, espera um minuto' } };
  const guardado = await pega(env, chave);
  if (!guardado?.eventos) return naoVale;
  let falhou = 0;
  const contas = await Promise.all(
    guardado.eventos.map(async ({ sala, me }) => {
      try {
        const r = await fetch(`${env.FIREBASE_DB}/rooms/${sala}.json`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(REDE_MS),
        });
        if (!r.ok) throw new Error(`o banco respondeu ${r.status}`);
        return minhaConta(limpa(await r.json()), me);
      } catch (err) {
        console.error(err);
        falhou++;
        return null;
      }
    }),
  );
  if (falhou && falhou === guardado.eventos.length) return { status: 502, corpo: { erro: 'banco fora' } };
  const eventos = contas
    .filter((e) => e !== null)
    .sort((a, b) => (b.ultima_mudanca || '').localeCompare(a.ultima_mudanca || ''));
  // soma em centavos: em reais o 0,1 + 0,2 sobra casa
  const soma = (sinal) => eventos.reduce((t, e) => t + Math.max(0, Math.round(sinal * e.saldo * 100)), 0) / 100;
  return {
    status: 200,
    corpo: {
      me_devem: soma(1),
      eu_devo: soma(-1),
      eventos,
      // evento que não deu pra ler fica fora da soma: quem mostra tem que saber
      ...(falhou ? { nao_consegui_ler: falhou } : {}),
    },
  };
}

/** a rota GET /meus-eventos. Qualquer origem pode ler: quem protege é o código, e aqui não tem cookie.
 * O código no endereço pode ficar no histórico e no registro de quem abre: o cabeçalho é melhor, e o endereço existe
 * pra quem só sabe abrir uma página @param {Request} req @param {any} env */
export async function rotaMeusEventos(req, env) {
  const cab = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex',
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cab });
  const responde = (status, corpo) =>
    new Response(JSON.stringify(corpo), {
      status,
      headers: { ...cab, 'Content-Type': 'application/json; charset=utf-8' },
    });
  if (req.method !== 'GET') return responde(405, { erro: 'só GET' });
  const bearer = (req.headers.get('Authorization') || '').match(/^Bearer (.+)$/i);
  const { status, corpo } = await meusEventos(bearer?.[1] ?? new URL(req.url).searchParams.get('codigo'), env);
  return responde(status, corpo);
}
