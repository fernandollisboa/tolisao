// temporário: prints do antes (a main, em ../antes) e do depois, com nomes inventados
const path = require('path');
const D = 86400000, H = Date.now();
const gente = ['Basílico', 'Clotildes', 'Zé Lento', 'Chico'];
const id = n => n.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
const [b, c, z, k] = gente.map(id), todos = [b, c, z, k];
const dados = { name: 'farofa', people: gente.map((name, i) => ({ id: id(name), name, at: i + 1 })), expenses: [
  { id: 'i1', desc: 'Casa na praia', amount: 480, payer: z, among: todos, at: H - 2 * D },
  { id: 'i2', desc: 'Mercado', amount: 160, payer: c, among: todos, at: H - 2 * D + 60000 },
  { id: 'i3', desc: 'Gasolina', amount: 90, payer: b, among: [b, z, k], at: H - D },
  { id: 'i4', desc: 'Janta', amount: 74.5, payer: z, among: [b, c], shares: { [b]: 4250, [c]: 3200 }, at: H - D + 60000 },
  { id: 'p1', kind: 'payment', desc: 'Pagamento', amount: 50, payer: b, among: [z], at: H - 3600000 },
] };
const abre = async p => { await p.click('#itemsHead'); await p.waitForTimeout(6000); await p.evaluate(() => document.fonts.ready); };
(async () => {
  const novo = require('./preview.cjs').preview, velho = require(path.resolve('../antes/specs/preview.cjs')).preview;
  const f = (tira, nome, quem, tema) => tira({ alvo: '#app', quem, tema, dados, pix: false, quieto: true, acao: abre, saida: `/tmp/fotos/${nome}.png` });
  await Promise.all([f(velho, 'antes', 'Basílico', 'papel'), f(novo, 'depois', 'Basílico', 'papel')]);
  await Promise.all([f(novo, 'natal', 'Basílico', 'natal'), f(novo, 'neon', 'Zé Lento', 'neon')]);
})().catch(e => { console.error(e); process.exit(1); });
