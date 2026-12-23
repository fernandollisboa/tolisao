// o segredo da chave pix (o tok): cada evento tem o seu, sorteado no cadastro e guardado só na gaveta daquele evento,
// e é ele que vai pro banco. A chave que eu levo pra outro evento (a turma, o "usar minha chave") ganha um tok novo:
// o de um evento não abre a chave de outro. Sem espaço no aparelho pra guardar o tok, a chave nem sobe
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doApp } from './_recorte.mjs';

const { putPix, poe, tela } = doApp(
  ['sorteia', 'putPix'],
  `let groupId = '', me = '', gavetas = {}, cheio = false, enviados = [], aparelho = {}, pixKeys = {};
   const roomKey = (id) => 'tolisa:' + id, room = () => gavetas[roomKey(groupId)] || {};
   const mexe = (k, f) => { if (cheio) return false; const o = structuredClone(gavetas[k] || {}); f(o); gavetas[k] = o; return true; };
   const device = () => aparelho, setDevice = (k, v) => { if (v === undefined) delete aparelho[k]; else aparelho[k] = v; };
   const tokDaDigital = async () => null, gravaPix = async (sala, pid, key, tok) => (enviados.push({ sala, pid, key, tok }), tela.subiu(), { ok: true, status: 200 });
   const tela = { subiu: () => {}, avisos: [], quem: 0, troca: (sala, eu, nomes, chaves) => { groupId = sala; me = eu; gente = nomes; pixKeys = chaves; }, chaves: () => pixKeys };
   let gente = null;
   const toast = (t) => tela.avisos.push(t), render = () => {}, quemAberto = () => true, showWho = () => { tela.quem++; }, ehCpf = () => false, nameOf = (id) => (gente ? gente[id] || '?' : id);
   const navigator = {};
   const poe = (o) => { ({ sala: groupId, eu: me } = o); gavetas = o.gavetas || {}; cheio = !!o.cheio; enviados = []; aparelho = o.aparelho || {}; tela.avisos.length = tela.quem = 0; tela.subiu = () => {};
     return { gavetas: () => gavetas, enviados: () => enviados, aparelho: () => aparelho }; };`,
  ['poe', 'tela'],
);
const A = 'a'.repeat(64),
  B = 'b'.repeat(64);

test('a minha chave levada pra outro evento ganha um tok novo, só na gaveta dele, e é ele que vai pro banco', async () => {
  const m = poe({ sala: B, eu: 'lia', gavetas: { [`tolisa:${A}`]: { pixTokens: { lia: 'tok-do-churras' } } }, aparelho: { pixKey: 'lia@exemplo.com' } });
  await putPix('lia', 'lia@exemplo.com');
  const [env] = m.enviados(),
    g = m.gavetas();
  assert.equal(env.sala, B);
  assert.match(env.tok, /^[a-z0-9]{32}$/);
  assert.notEqual(env.tok, 'tok-do-churras');
  assert.equal(g[`tolisa:${B}`].pixTokens.lia, env.tok);
  assert.deepEqual(g[`tolisa:${A}`], { pixTokens: { lia: 'tok-do-churras' } }, 'a gaveta do outro evento não muda');
  assert.ok(!JSON.stringify(m.aparelho()).includes(env.tok), 'o tok não fica na gaveta do aparelho');
});

test('trocar a chave mantém o tok que o evento já tinha', async () => {
  const m = poe({ sala: B, eu: 'lia', gavetas: { [`tolisa:${B}`]: { pixTokens: { lia: 'tok-da-praia' } } } });
  await putPix('lia', 'lia@novo.com');
  assert.equal(m.enviados()[0].tok, 'tok-da-praia');
});

test('sem espaço pra guardar o tok, a chave não sobe: subiria presa pra sempre', async () => {
  const m = poe({ sala: B, eu: 'lia', cheio: true });
  await putPix('lia', 'lia@exemplo.com');
  assert.deepEqual(m.enviados(), []);
});

test('trocou de evento enquanto a chave subia: ela não aparece no outro, e o nome guardado é o de quem salvou', async () => {
  for (const [key, chaves, aparelho] of [
    ['lia@exemplo.com', {}, { pixKey: 'lia@exemplo.com', pixName: 'Lia' }], // cadastrou
    ['', { lia: 'lia@exemplo.com' }, {}], // apagou, e a do aparelho era ela
  ]) {
    const m = poe({ sala: A, eu: 'lia', aparelho: key ? {} : { pixKey: 'lia@exemplo.com', pixName: 'Lia' } });
    tela.troca(A, 'lia', { lia: 'Lia' }, chaves);
    // na praia a Lia tem o mesmo id (a turma trazida), outra chave e outro nome
    tela.subiu = () => tela.troca(B, 'lia', { lia: 'Lia Souza' }, { lia: 'praia@exemplo.com' });
    await putPix('lia', key);
    assert.equal(m.enviados()[0].sala, A);
    assert.deepEqual(m.aparelho(), aparelho);
    assert.deepEqual(tela.chaves(), { lia: 'praia@exemplo.com' });
    assert.equal(tela.quem, 0, 'o quem é você da praia não se refaz');
    assert.deepEqual(tela.avisos, [key ? 'Pix salvo. Agora é só esperar cair.' : 'Chave apagada.']);
  }
});
