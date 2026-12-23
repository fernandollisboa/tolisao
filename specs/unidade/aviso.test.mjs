// o aviso no celular do evento esquecido antes de o esquecer desligar o aviso: ao abrir o site, sai a inscrição de
// cada evento escondido que ainda tinha o aviso ligado. Migração: sai junto com o desligaEsquecidos().
// E ligar o 🔔 trocando de evento no meio: o aviso é do evento em que a pessoa tocou (#480)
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

// ligar passa por vários await (a permissão, o service worker, a chave, a inscrição), e dá pra trocar de evento em
// qualquer um deles. Aqui roda o tocaAviso() de verdade, com o navegador e a API de mentira, trocando em cada passo
const LIGA = ['ls', 'DEVICE', 'gaveta', 'mexe', 'device', 'room', 'nameOf', 'sorteia'].concat(
  ['avisoLigado', 'bytesDe', 'pushTok', 'jaDisseSim', 'tocaAviso', 'DB', 'API'],
);
const CELULAR = `
  let groupId = null, roomName = '', me = null, state = null, mexendoAviso = false, permissao = 'default', noPasso = () => {}, recusa = false;
  const dados = {}, localStorage = { getItem: (k) => dados[k] ?? null, setItem: (k, v) => { dados[k] = v; }, removeItem: (k) => { delete dados[k]; } };
  const passos = [], pedidos = [], avisos = [], noSw = {}, convite = null;
  const passa = async (nome) => { await null; passos.push(nome); noPasso(nome); };
  const Notification = { get permission() { return permissao; }, requestPermission: async () => { await passa('permissão'); return (permissao = 'granted'); } };
  const window = { Notification };
  const sub = { endpoint: 'https://push.exemplo/celular', toJSON() { return { endpoint: this.endpoint }; } };
  const pushManager = { getSubscription: async () => { await passa('já inscrito?'); return null; }, subscribe: async () => { await passa('inscrição'); return sub; } };
  const navigator = { serviceWorker: { register: async () => { await passa('registro'); }, ready: { then: (ok) => passa('ready').then(() => ok({ pushManager })) } } };
  const fetch = async () => { await passa('chave'); return { ok: true, json: async () => ({ chave: 'AAAA' }) }; };
  const postaApi = async (rota, corpo) => { pedidos.push({ rota, ...corpo }); await passa(rota); return { ok: !recusa, status: recusa ? 403 : 200 }; };
  const avisosDb = async (modo, f) => { f({ put: (o) => { noSw[o.sala] = o; } }); await passa('gaveta do sw'); };
  const iPhoneSemApp = () => false, jaInstalado = () => false, render = () => {}, toast = (t) => avisos.push(t);
  const cel = { passos, pedidos, avisos, noSw, noPasso: (f) => { noPasso = f; }, recusa: () => { recusa = true; }, permite: () => { permissao = 'granted'; },
    abre(id, code, quem, nome) { groupId = id; roomName = code; me = quem; state = nome ? { people: [{ id: quem, name: nome }] } : null; } };
`;
const CHURRAS = sala('a'),
  PRAIA = sala('b');
/** um celular com o churras aberto, e a praia que já tem o tok dela e o aviso em nome do Zeca */
const celular = () => {
  const app = doApp(LIGA, CELULAR, ['cel']);
  app.mexe(`tolisa:${CHURRAS}`, (o) => Object.assign(o, { me: 'bia', pushOn: 'ana' }));
  app.mexe(`tolisa:${PRAIA}`, (o) => Object.assign(o, { me: 'zeca', pushTok: 'p'.repeat(32) }));
  app.cel.abre(CHURRAS, 'churras', 'bia', 'Bia');
  return app;
};
const PASSOS = ['permissão', 'registro', 'ready', 'já inscrito?', 'chave', 'inscrição', 'gaveta do sw', '/inscreve'];

test('trocou de evento enquanto o 🔔 ligava: o aviso fica no evento em que tocou', async (t) => {
  for (const calado of [false, true])
    for (const passo of calado ? PASSOS.slice(1) : PASSOS)
      for (const carregando of [false, true])
        await t.test(`${calado ? 'sozinho' : 'no toque'}, troca no passo "${passo}"${carregando ? ', nota ainda vazia' : ''}`, async () => {
          const { cel, gaveta, mexe, tocaAviso } = celular(),
            praia = gaveta(`tolisa:${PRAIA}`);
          if (calado) {
            cel.permite();
            mexe('tolisa', (o) => (o.avisoSim = true));
          }
          cel.noPasso((p) => p === passo && cel.abre(PRAIA, 'praia', 'zeca', carregando ? '' : 'Zeca'));
          await tocaAviso(calado);
          assert.ok(cel.passos.includes(passo));
          const { pushOn, pushTok } = gaveta(`tolisa:${CHURRAS}`);
          assert.equal(pushOn, 'bia');
          assert.deepEqual(gaveta(`tolisa:${PRAIA}`), praia, 'a gaveta da praia não muda');
          assert.match(pushTok, /^[a-z0-9]{32}$/);
          // a inscrição do churras vai com o tok do churras, e quem sai é quem tinha o aviso nele
          const endpoint = 'https://push.exemplo/celular';
          assert.deepEqual(cel.pedidos, [
            { rota: '/inscreve', sala: CHURRAS, pessoa: 'bia', sub: { endpoint }, tok: pushTok },
            { rota: '/desinscreve', sala: CHURRAS, pessoa: 'ana', endpoint, tok: pushTok },
          ]);
          // e o sw.js abre o churras pelo código do churras
          assert.deepEqual(Object.keys(cel.noSw), [CHURRAS]);
          assert.equal(cel.noSw[CHURRAS].code, 'churras');
          assert.deepEqual(cel.avisos, calado ? [] : ['Aviso ligado 🔔 gasto contigo e pix pra ti chegam aqui']);
        });
});

test('trocou de evento e a API recusou: o recado diz o nome de quem tocou', async () => {
  const { cel, tocaAviso } = celular();
  cel.recusa();
  cel.noPasso((p) => p === 'registro' && cel.abre(PRAIA, 'praia', 'zeca', 'Zeca'));
  await tocaAviso();
  assert.deepEqual(cel.avisos, ['O aviso de Bia tá ligado em outro celular']);
});
