const { preview } = require('./preview.cjs'), fs = require('fs');
(async () => {
  const acao = async p => { await p.locator('#mineRows [data-settle]').first().click(); await p.waitForSelector('#quitaQr svg'); await p.waitForTimeout(900); };
  for (const [nome, op] of [['papel', { tema: 'papel' }], ['neon', { tema: 'neon' }], ['natal', { tema: 'natal' }]]) {
    const f = await preview({ ...op, largura: 1100, altura: 860, recorte: { x: 200, y: 0, width: 700, height: 860 }, acao, saida: `/tmp/${nome}.png` });
    const b = fs.readFileSync(f).toString('base64');
    console.log('@@INI ' + nome + '.png'); for (let i = 0; i < b.length; i += 4000) console.log('@@' + b.slice(i, i + 4000)); console.log('@@FIM');
  }
})().catch(e => { console.error(e); process.exit(1); });
