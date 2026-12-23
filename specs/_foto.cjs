// temporário: as fotos do preview tiradas no CI
const { preview } = require('./preview.cjs');
const abre = async p => { await p.click('#itemsHead'); await p.waitForTimeout(900); };
(async () => {
  await Promise.all([
    preview({ alvo: '#app', quem: 'Mengla', tema: 'papel', acao: abre, saida: '/tmp/fotos/conta-papel.png' }),
    preview({ alvo: '#app', quem: 'Júlia', tema: 'natal', acao: abre, saida: '/tmp/fotos/conta-natal.png' }),
    preview({ alvo: '#app', quem: 'Mengla', tema: 'neon', acao: abre, saida: '/tmp/fotos/conta-neon.png' }),
    preview({ alvo: '#sheet .paper', quem: 'Lia', tema: 'papel', acao: async p => { await p.click('#fab'); await p.waitForTimeout(500); }, saida: '/tmp/fotos/anotar.png' }),
    preview({ alvo: '#overlay .paper', quem: 'Fernando', tema: 'papel', acao: async p => { await p.click('[data-recebi]'); await p.fill('#quitaValor', '5000'); await p.waitForTimeout(500); }, saida: '/tmp/fotos/recebi.png' }),
  ]);
})().catch(e => { console.error(e); process.exit(1); });
