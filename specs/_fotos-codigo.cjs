// temporário: os prints do código pessoal, em base64 no log
const { chromium } = require('./_pw.cjs');
const servir = require('./_serve.cjs'), { Banco } = require('./_banco.cjs'), { Api } = require('./_api.cjs');
const DIA = 86400000, H = Date.now();
const gente = (...n) => n.map((name, i) => ({ id: name.toLowerCase(), name, at: i + 1 }));
const g = (id, amount, payer, among, at) => ({ id, desc: id, amount, payer, among, at });
(async () => {
  const banco = new Banco(), api = new Api();
  const salas = [
    { v: 2, name: 'praia', updatedAt: H - DIA, people: gente('Lia', 'Caio', 'Duda'), deleted: [], gone: [], expenses: [g('casa', 360, 'lia', ['lia', 'caio', 'duda'], H - DIA)] },
    { v: 2, name: 'churras', updatedAt: H - 3 * DIA, people: gente('Lia', 'Rafa'), deleted: [], gone: [], expenses: [g('carne', 90, 'rafa', ['lia', 'rafa'], H - 3 * DIA)] },
  ];
  const gavetas = Object.fromEntries(salas.map(s => ['tolisa:' + banco.sala(s), JSON.stringify({ code: s.name, me: 'lia', openedAt: H, snapshot: s })]));
  const { srv, porta } = await servir({ banco, api });
  const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  const solta = (nome, buf) => { const t = buf.toString('base64'); console.log(`@@INI ${nome}`); for (let i = 0; i < t.length; i += 4000) console.log('@@' + t.slice(i, i + 4000)); console.log('@@FIM'); };
  const fluxo = async (lang, tema) => {
    const T = lang === 'en' ? ['My events', 'create code', 'cancel code', 'cancel code'] : ['Meus eventos', 'criar código', 'cancelar código', 'cancelar código'];
    const ctx = await b.newContext({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    await ctx.addInitScript(([gs, t]) => { if (sessionStorage.x) return; sessionStorage.x = 1; for (const [k, v] of Object.entries(gs)) localStorage.setItem(k, v); localStorage.setItem('tolisa', JSON.stringify(t)); }, [gavetas, { myName: 'Lia', lang, ...(tema ? { tema } : {}) }]);
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERRO', e.message)); p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text()));
    await p.goto(`http://localhost:${porta}/`); await p.waitForSelector('#gateCode'); await p.waitForTimeout(1500);
    const fotos = [], foto = async n => { await p.waitForTimeout(500); fotos.push([n, (await p.screenshot({ type: 'png' })).toString('base64')]); };
    const bt = n => p.getByRole('button', { name: n, exact: true });
    await foto('1 · toca em ' + T[0]); await bt(T[0]).click(); await foto('2 · criar');
    await bt(T[1]).click(); await p.waitForSelector('#codCopia'); await foto('3 · copiar');
    await bt(T[2]).click(); await p.waitForSelector('#okBtn'); await foto('4 · cancelar');
    await p.click('#okBtn'); await p.waitForSelector('#codCria'); await foto('5 · cancelado');
    await ctx.close(); return fotos;
  };
  for (const [nome, lang, tema] of [['pt', 'pt', ''], ['neon', 'pt', 'neon'], ['en', 'en', '']]) {
    const f = await fluxo(lang, tema), m = await b.newPage({ viewport: { width: 5 * 414 + 24, height: 740 } });
    await m.setContent(`<body style="margin:0;background:#15171a;color:#9fd;font:20px ui-monospace,monospace;padding:20px"><div style="display:flex;gap:24px">${f.map(([n, s]) => `<div><div style="margin-bottom:8px">${n}</div><img style="width:390px;display:block" src="data:image/png;base64,${s}"></div>`).join('')}</div></body>`);
    await m.waitForTimeout(300); solta(nome, await m.screenshot({ type: 'jpeg', quality: 82, fullPage: true })); await m.close();
  }
  await b.close(); srv.close();
})().catch(e => { console.log('FALHOU', e); process.exit(1); });
