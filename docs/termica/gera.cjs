// gera os layouts do tô lisa pro Estúdio Térmica (.json pra Importar) e mostra como saem na térmica (203 dpi, preto e branco)
const { chromium } = require('../../specs/_pw.cjs');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'modelos');
const { layouts, W, Wmm, PX } = require('./layouts.cjs');
const HOJE = new Date().toLocaleDateString('pt-BR');

// o que o Estúdio faz ao desenhar (sty, body, pixPayload, paintImg), só pros tipos usados aqui
function desenha({ items, gaps, W }) {
  const FONTS = { VT323: "'VT323',monospace" }, esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const auto = t => ['text', 'icon', 'tab', 'eq', 'tl'].includes(t);
  const asc = (t, n) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().trim().slice(0, n), tl = (id, v) => id + String(v.length).padStart(2, '0') + v;
  function crc16(t) { let c = 0xFFFF; for (let i = 0; i < t.length; i++) { c ^= t.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
  function pixPayload(i) { const a = String(i.amt || '').replace(/[^\d,.]/g, ''), n = parseFloat(a.includes(',') ? a.replace(/\./g, '').replace(',', '.') : a), tx = asc(i.tx, 25).replace(/ /g, '') || '***';
    const p = tl('00', '01') + tl('01', '11') + tl('26', tl('00', 'br.gov.bcb.pix') + tl('01', String(i.key || '').trim())) + tl('52', '0000') + tl('53', '986') + (n > 0 ? tl('54', n.toFixed(2)) : '') + tl('58', 'BR') + tl('59', asc(i.nm, 25) || 'NAO INFORMADO') + tl('60', asc(i.city, 15) || 'BRASIL') + tl('62', tl('05', tx)) + '6304'; return p + crc16(p); }
  const sty = i => (i.t === 'text' || i.t === 'tl') ? `font:${i.b ? 'bold ' : ''}${i.z}px ${FONTS[i.f]};text-align:${i.a};line-height:1.2;white-space:pre-wrap;overflow-wrap:anywhere;${i.inv ? 'background:#000;color:#fff;padding:2px 4px;' : ''}` : '';
  const qrSvg = s => { const q = qrcode(0, 'M'); q.addData(s); q.make(); const m = q.getModuleCount(); let r = ''; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) if (q.isDark(y, x)) r += `<rect x="${x + 2}" y="${y + 2}" width="1.02" height="1.02"/>`; return `<svg viewBox="0 0 ${m + 4} ${m + 4}" shape-rendering="crispEdges" preserveAspectRatio="none"><rect width="${m + 4}" height="${m + 4}" fill="#fff"/>${r}</svg>`; };
  const barSvg = (s, f) => { const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); JsBarcode(v, s, { format: f, displayValue: false, margin: 0, height: 40, width: 2 }); v.setAttribute('viewBox', '0 0 ' + v.getAttribute('width').replace('px', '') + ' ' + v.getAttribute('height').replace('px', '')); v.setAttribute('preserveAspectRatio', 'none'); v.removeAttribute('width'); v.removeAttribute('height'); return v.outerHTML; };
  const cwg = i => { const a = String(i.cw || '').split(';').map(Number).filter(Boolean); return a.length ? '<colgroup>' + a.map(c => `<col style="width:${c}%">`).join('') + '</colgroup>' : ''; };
  const body = i => i.t === 'text' ? esc(i.s) : i.t === 'qr' ? qrSvg(i.s) : i.t === 'pix' ? qrSvg(pixPayload(i)) : i.t === 'bar' ? barSvg(i.s, i.fmt)
    : i.t === 'tl' ? `<div style="display:flex;align-items:flex-end;gap:4px"><span style="white-space:pre-wrap">${esc(i.s)}</span><i style="flex:1;min-width:6px;border-bottom:${i.th}px ${i.st} #000;margin-bottom:.25em"></i><span style="white-space:pre-wrap">${esc(i.s2)}</span></div>`
    : i.t === 'line' ? `<div style="border-top:${i.th}px ${i.st} #000;margin-top:4px"></div>`
    : i.t === 'tab' ? `<table style="width:100%;border-collapse:collapse;table-layout:fixed;font:${i.z}px ${FONTS[i.f]}">${cwg(i)}${String(i.tab).split('\n').map((r, k) => `<tr>${r.split(';').map(c => `<td style="border:1px solid #000;padding:2px 2px;word-break:break-word;${i.hd && !k ? 'font-weight:bold' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`
    : '<canvas></canvas>';
  const P = document.getElementById('paper'); P.innerHTML = ''; P.style.width = W + 'px';
  let y = 8; const avisos = [], pix = [];
  items.forEach((i, k) => {
    if (i.junto && k) { i.y = Math.round(items[k - 1].y - (items[k - 1].dy || 0) + (i.dy || 0)); } else i.y = Math.round(y + (i.dy || 0));
    const d = document.createElement('div'); d.className = 'it'; d.dataset.k = k;
    d.style.cssText = `left:${i.x}px;top:${i.y}px;width:${i.w}px;${auto(i.t) ? '' : 'height:' + i.h + 'px;'}${sty(i)}`;
    d.innerHTML = body(i); P.appendChild(d);
    if (i.t === 'pix') pix.push(pixPayload(i));
    if (d.scrollWidth > d.clientWidth + 1 || (i.t === 'tl' && d.offsetHeight > i.z * 1.3 + 1)) avisos.push(`"${i.s}" não coube`);
    const fundo = i.y - (i.dy || 0) + (i.dy || 0) + d.offsetHeight + gaps[k];
    y = i.junto ? Math.max(y, Math.round(fundo)) : Math.round(fundo);
  });
  P.style.height = (y + 10) + 'px';
  return { ys: items.map(i => i.y), h: y + 10, avisos, pix };
}
function pontilha({ src, w, h, th, m = 'd', hs = 6 }) { // o pontilhado (Floyd–Steinberg) do paintImg
  return new Promise(ok => { const im = new Image(); im.onload = () => {
    const c = document.createElement('canvas'); w = Math.round(w * 2); h = Math.round(h * 2); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), a = d.data, g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) g[i] = a[i * 4] * .3 + a[i * 4 + 1] * .59 + a[i * 4 + 2] * .11;
    if (m === 'h') { const c = Math.max(3, hs), ca = Math.cos(Math.PI / 4), sa = Math.sin(Math.PI / 4), k = th / 128; for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const u = (xx * ca + y * sa) / c, v = (-xx * sa + y * ca) / c, pt = (Math.cos(2 * Math.PI * u) + Math.cos(2 * Math.PI * v)) / 4 + .5; g[y * w + xx] = g[y * w + xx] / 255 < pt * k ? 0 : 255; } }
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const i = y * w + xx, o = g[i], v = o < th ? 0 : 255; g[i] = v; if (m !== 'd') continue; const e = o - v; if (xx + 1 < w) g[i + 1] += e * 7 / 16; if (y + 1 < h) { if (xx > 0) g[i + w - 1] += e * 3 / 16; g[i + w] += e * 5 / 16; if (xx + 1 < w) g[i + w + 1] += e / 16; } }
    for (let i = 0; i < w * h; i++) { a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = g[i]; a[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); ok(c.toDataURL()); }; im.src = src; });
}
const preto = ({ src, z, pad }) => new Promise(ok => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), a = d.data; for (let k = 0; k < a.length; k += 4) { const v = (a[k] * .3 + a[k + 1] * .59 + a[k + 2] * .11) < 160 ? 0 : 255; a[k] = a[k + 1] = a[k + 2] = v; } x.putImageData(d, 0, 0);
  const o = document.createElement('canvas'); o.width = c.width * z + pad * 2; o.height = c.height * z + pad * 2; const ox = o.getContext('2d'); ox.fillStyle = '#3a3a3a'; ox.fillRect(0, 0, o.width, o.height); ox.imageSmoothingEnabled = false; ox.drawImage(c, pad, pad, c.width * z, c.height * z); ok(o.toDataURL('image/png')); }; im.src = src; });

(async () => {
  const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  const vt = fs.readFileSync(path.join(R, 'fonts/vt323.woff2')).toString('base64');
  const html = `<html><head><style>@font-face{font-family:VT323;src:url(data:font/woff2;base64,${vt})}*{box-sizing:border-box}
    body{margin:0;background:#fff}#paper{position:relative;background:#fff;color:#000;overflow:hidden;font-family:"Courier New",monospace}
    .it{position:absolute}.it svg,.it canvas,.it img{display:block;width:100%;height:100%}.it img{image-rendering:pixelated}</style>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jsbarcode/3.11.6/JsBarcode.all.min.js"></script></head><body><div id="paper"></div></body></html>`;
  const p = await b.newPage({ deviceScaleFactor: 8 / PX, viewport: { width: Math.ceil(W), height: 2000 } });
  await p.setContent(html); await p.evaluate(() => document.fonts.load('12px VT323'));
  const diva = 'data:image/png;base64,' + fs.readFileSync(path.join(R, 'diva.png')).toString('base64');
  const jpg = await p.evaluate(src => new Promise(ok => { const im = new Image(); im.onload = () => { const k = Math.min(1, 600 / im.width), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', .85)); }; im.src = src; }), diva);
  const tiras = [];
  for (const lay of layouts) {
    if (process.argv[2] && !lay.nome.startsWith(process.argv[2]) && !process.argv.slice(2).includes(lay.nome)) continue;
    let n = 0; const items = [];
    for (const [i] of lay.itens) {
      const it = { ...i, id: 't' + (n++).toString(36) + Date.now().toString(36) };
      if (i.src === 'DIVA') it.src = jpg;
      else if (String(i.src).startsWith('ARQ:')) { const f = i.src.slice(4); it.src = await p.evaluate(({ src, c, c2 }) => new Promise(ok => { const im = new Image(); im.onload = () => { const [x0, y0, w0, h0] = c || [0, 0, im.width, im.height], k = Math.min(1, 600 / w0), cv = document.createElement('canvas'); cv.width = Math.round(w0 * k); cv.height = Math.round(h0 * k); const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.filter = c2 || 'none'; x.drawImage(im, x0, y0, w0, h0, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/jpeg', .85)); }; im.src = src; }), { src: 'data:image/' + (f.endsWith('png') ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64'), c: i.crop, c2: i.fx }); delete it.crop; delete it.fx; }
      items.push(it);
    }
    // pra ver: troca as {variáveis} pela 1ª linha do lote, como o "Imprimir lote" faz
    const L = (lay.bt || '').split('\n'), H = (L[0] || '').split(';'), row = (L[1] || '').split(';');
    const sub = t => String(t).replace(/\{(\w+)\}/g, (m, v) => v === 'data' ? HOJE : H.indexOf(v) >= 0 ? row[H.indexOf(v)] : m);
    const vis = items.map(i => { const j = { ...i }; for (const k of ['s', 's2', 'tab', 'amt', 'tx']) if (j[k] != null) j[k] = sub(j[k]); return j; });
    const r = await p.evaluate(desenha, { items: vis, gaps: lay.itens.map(([, g]) => g), W });
    for (const [k, i] of vis.entries()) if (i.t === 'img') { const u = await p.evaluate(pontilha, i); await p.evaluate(({ k, u }) => { document.querySelector(`[data-k="${k}"]`).innerHTML = `<img src="${u}">`; }, { k, u }); }
    items.forEach((i, k) => (i.y = r.ys[k]));
    const doc = { w: Wmm, h: r.h, dx: 0, items, ...(lay.bt ? { bt: lay.bt, n0: 1, rep: 1 } : {}) };
    fs.writeFileSync(path.join(OUT, `tolisa-${lay.nome}.json`), JSON.stringify(doc));
    await p.setViewportSize({ width: Math.ceil(W), height: r.h }); await p.waitForTimeout(100);
    const shot = await p.locator('#paper').screenshot();
    const u = await p.evaluate(preto, { src: 'data:image/png;base64,' + shot.toString('base64'), z: 2, pad: 0 });
    const arq = path.join(OUT, `tolisa-${lay.nome}.png`); fs.writeFileSync(arq, Buffer.from(u.split(',')[1], 'base64'));
    tiras.push({ arq, titulo: lay.titulo });
    // pra imprimir direto: tamanho real da cabeça térmica (8 pontos/mm), sem borda
    const u1 = await p.evaluate(preto, { src: 'data:image/png;base64,' + shot.toString('base64'), z: 1, pad: 0 });
    fs.writeFileSync(path.join(OUT, `tolisa-${lay.nome}-imprimir.png`), Buffer.from(u1.split(',')[1], 'base64'));
    console.log(lay.nome.padEnd(9), `${(r.h / PX).toFixed(0)} mm`, r.avisos.length ? 'AVISOS: ' + r.avisos.join('; ') : '', r.pix.length ? 'pix: ' + r.pix[0] : '');
  }
  // a folha com tudo lado a lado
  const f = await b.newPage({ viewport: { width: 1800, height: 10 } });
  await f.setContent(`<body style="margin:0;background:#15171a;color:#e8e8e8;font:18px ui-monospace,monospace;padding:20px"><div style="display:flex;gap:24px;align-items:flex-start">${tiras.map(t => `<div><div style="margin-bottom:8px;color:#9fd">${t.titulo}</div><img src="data:image/png;base64,${fs.readFileSync(t.arq).toString('base64')}" style="width:330px;display:block"></div>`).join('')}</div></body>`);
  await f.setViewportSize({ width: 1800, height: await f.evaluate(() => document.body.scrollHeight) });
  await f.screenshot({ path: path.join(OUT, process.argv[2] ? 'folha-' + process.argv.slice(2).join('-') + '.png' : 'folha.png'), fullPage: true });
  await b.close();
})();
