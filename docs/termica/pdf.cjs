// PDF do tamanho exato da tira (44 mm de largura), com a imagem preto e branco de 203 dpi
const { chromium } = require('../../specs/_pw.cjs'); const fs = require('fs');
(async () => {
  const [png, json, saida] = process.argv.slice(2), d = JSON.parse(fs.readFileSync(json)), hmm = (d.h / 3.7795).toFixed(2);
  const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM }); const p = await b.newPage();
  await p.setContent(`<style>@page{size:44mm ${hmm}mm;margin:0}html,body{margin:0}img{display:block;width:44mm;height:${hmm}mm;image-rendering:pixelated}</style><img src="data:image/png;base64,${fs.readFileSync(png).toString('base64')}">`);
  await p.pdf({ path: saida, width: '44mm', height: hmm + 'mm', printBackground: true, pageRanges: '1' });
  console.log(saida, '44 x', hmm, 'mm'); await b.close();
})();
