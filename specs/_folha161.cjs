// temporário (#161): a folha de opções do ✔ paguei e o vídeo da piscada, em base64 no log
const { preview } = require('./preview.cjs'), { video } = require('./video.cjs');
const { chromium } = require('./_pw.cjs');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const T = os.tmpdir(), H = Date.now();
const gente = ['Fernando', 'Júlia', 'Lia'].map(name => ({ id: name.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase(), name }));
const dados = { name: 'bailedamada', people: gente, expenses: [
  { id: 'i1', desc: 'Airbnb', amount: 300, payer: 'fernando', among: ['fernando', 'lia'], at: H - 3 * 86400000 },
  { id: 'i2', desc: 'Gasolina', amount: 120, payer: 'julia', among: ['julia', 'lia'], at: H - 2 * 86400000 } ] };
const SELO = `.sl{display:inline-block;border:1.5px solid currentColor;border-radius:44% 56% 47% 53%/58% 46% 54% 42%;padding:1px 5px;font-size:13px;line-height:1;transform:rotate(-8deg)}`;
const CARIMBO = `#mineRows button.ico.ok{font-family:'Permanent Marker',cursive;font-size:14px;letter-spacing:.5px;border:1.5px solid var(--green);border-radius:44% 56% 47% 53%/58% 46% 54% 42%;box-shadow:none;rotate:-4deg;padding:0 12px}`;
const V = [
  ['A', 'como está', '✔ paguei', ''],
  ['B', 'emoji ✅', '✅ paguei', ''],
  ['C', 'emoji ☑️', '☑️ paguei', ''],
  ['D', 'emoji 💸', '💸 paguei', ''],
  ['E', 'emoji 🤑', '🤑 paguei', ''],
  ['F', '✔ num selo', '<span class="sl">✔</span> paguei', SELO],
  ['G', 'botão carimbo', 'PAGUEI', CARIMBO],
  ['H', 'só texto', 'paguei', ''],
];
const solta = (nome, f) => { const t = fs.readFileSync(f).toString('base64'); console.log(`@@INI ${nome}`); for (let i = 0; i < t.length; i += 4000) console.log('@@' + t.slice(i, i + 4000)); console.log('@@FIM'); };
// a segunda linha sai acesa, como no meio da piscada
const CHEIO = `#mineRows .row:nth-child(n+2 of .sub) .ok{background:var(--green)!important;color:var(--card)!important}`;
const pinta = html => `document.querySelectorAll('#mineRows .ok[data-settle]').forEach(b => { b.innerHTML = ${JSON.stringify(html)}; })`;
(async () => {
  if (process.argv[2] === 'folha') {
  const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  for (const tema of ['papel', 'neon']) {
    const fotos = [];
    for (const [k, nome, html, css] of V) {
      const saida = path.join(T, `f-${tema}-${k}.png`);
      await preview({ alvo: '#mine', quem: 'Lia', largura: 360, dados, tema, quieto: true, saida,
        acao: async p => { await p.addStyleTag({ content: css + CHEIO }); await p.waitForSelector('#mineRows [data-pix]'); await p.evaluate(pinta(html)); await p.waitForTimeout(500); await p.evaluate(pinta(html)); } });
      fotos.push([`${k} · ${nome}`, fs.readFileSync(saida).toString('base64')]);
    }
    const m = await b.newPage({ viewport: { width: 2 * 384 + 24, height: 500 }, deviceScaleFactor: 2 });
    await m.setContent(`<body style="margin:0;background:#15171a;color:#9fd;font:18px ui-monospace,monospace;padding:20px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:24px">${fotos.map(([n, s]) => `<div><div style="margin-bottom:8px">${n}</div><img style="max-width:360px;display:block" src="data:image/png;base64,${s}"></div>`).join('')}</div></body>`);
    await m.waitForTimeout(300);
    const f = path.join(T, `folha-${tema}.png`); await m.screenshot({ path: f, fullPage: true }); solta(`paguei-${tema}.png`, f);
  }
  await b.close(); return; }
  // o vídeo: as mesmas letras, uma embaixo da outra, na piscada de quem deve pra três
  const partes = [];
  for (const [k, nome, html, css] of V.filter(v => 'ABDFGH'.includes(v[0]))) {
    const js = `(() => { const css = ${JSON.stringify(css)}, html = ${JSON.stringify(html)};
      const veste = () => document.querySelectorAll('#mineRows .ok[data-settle]:not([data-v])').forEach(b => { b.dataset.v = 1; b.innerHTML = html; });
      addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.body.append(s); new MutationObserver(veste).observe(document.body, { childList: true, subtree: true }); veste(); }); })()`;
    const f = path.join(T, `v-${k}.webm`);
    await video('piscas', { js, saida: f, vel: 1, tema: 'papel', altura: 420 });
    partes.push([k, nome, f]);
  }
  const nomeSo = n => n.replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const filtros = partes.map(([k, n], i) => `[${i}:v]crop=390:210:0:105,setpts=PTS-STARTPTS,drawtext=text='${k} ${nomeSo(n)}':x=8:y=4:fontsize=15:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=4[v${i}]`).join(';')
    + ';' + [0, 2, 4].map(i => `[v${i}][v${i + 1}]hstack[h${i}]`).join(';') + ';[h0][h2][h4]vstack=inputs=3[o]';
  const mp4 = path.join(T, 'piscada.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...partes.flatMap(p => ['-i', p[2]]), '-filter_complex', filtros, '-map', '[o]', '-r', '25', '-c:v', 'libx264', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
  solta('piscada.mp4', mp4);
})().catch(e => { console.log('FALHOU', e); process.exit(1); });
