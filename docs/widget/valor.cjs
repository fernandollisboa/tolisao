const { chromium } = require('../../specs/_pw.cjs'), fs = require('fs');
const PAL=(fs.readFileSync(__dirname+'/../../app.js','utf8').match(/const PALETTE = \[([\s\S]*?)\]/)||[,''])[1].match(/#[0-9a-f]{3,6}/gi)||['#1f5470','#a65a3a','#6b3fa0','#2a7a6e'];
const f='data:font/woff2;base64,'+fs.readFileSync(__dirname+'/../../fonts/vt323.woff2','base64');
const balao='<svg viewBox="0 0 20 20" width="20" height="20"><path d="M2 3h16v11h-6l-2 3-2-3H2z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 7h8M6 10h8" stroke="currentColor" stroke-width="1.6"/></svg>';
const gira='<svg viewBox="0 0 24 24" width="18" height="18"><path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const G=[['Ana','praia','240,00',240],['Beto','churrasco','140,50',140.5],['Carolina','churrasco','59,50',59.5],['Duda','mercado','40,00',40]];
const cab=`<div class="cab"><div><small>me devem</small><div class="n">R$ 480,00</div></div><span class="q r">${gira}</span><span class="q v">${balao}</span></div><hr>`;
const nome=(q,e)=>`<div class="nm"><span>${q}</span><small>${e}</small></div>`;
const lista=h=>cab+`<div class="rola">${G.map(h).join('')}</div>`;
const op=[
['2 · corrigido','balão reto, na linha do total',168,122,`<div class="cab"><div class="n m">R$ 480,00</div><span class="q v p2">${balao}</span></div><hr><div class="rola">${G.map(([q,,v])=>`<div class="l"><span>${q}</span><i></i><b>${v}</b></div>`).join('')}</div>`],
['3 · igual','só o balão novo',168,257,`<small>me devem</small><div class="n">R$ 480,00</div><hr><div class="rola">${G.map(([q,e,v])=>`<div class="pi"><div class="l"><span>${q}</span><i></i><b>${v}</b></div><small>${e}</small></div>`).join('')}</div><div class="bt">${balao} Claude</div>`],
['5a · pontilhado','como linha de nota fiscal',258,257,lista(([q,e,v])=>`<div class="pi g"><div class="l"><span>${q}</span><i></i><b>${v}</b></div><small>${e}</small></div>`)],
['5b · valor grande','sem enfeite, tracejado entre as pessoas',258,257,lista(([q,e,v])=>`<div class="li tr">${nome(q,e)}<b class="gr">${v}</b></div>`)],
['5c · bolinha da pessoa','inicial na cor dela, valor à direita',258,257,lista(([q,e,v],i)=>`<div class="li"><em style="background:${PAL[i]}">${q[0].toUpperCase()}</em>${nome(q,e)}<b class="md">${v}</b></div>`)],
['5d · marca-texto','o valor riscado de verde claro',258,257,lista(([q,e,v])=>`<div class="li">${nome(q,e)}<b class="md mt">${v}</b></div>`)],
['5e · barrinha','comparado com quem deve mais',258,257,lista(([q,e,v,n])=>`<div class="pi g"><div class="l"><span>${q} <small>${e}</small></span><i class="s"></i><b>${v}</b></div><div class="ba"><u style="width:${n/2.4}%"></u></div></div>`)]];
const w=([t,d,x,y,h])=>`<div class="op" style="width:${x}px"><h3>${t}</h3><p>${d}</p><div class="w" style="height:${y}px"><div class="p">${h}</div></div></div>`;
const lado=c=>`<section class="${c}"><div class="lin">${w(op[0])}${w(op[1])}</div>${[[2,3],[4,5],[6]].map(l=>`<div class="lin">${l.map(i=>w(op[i])).join('')}</div>`).join('')}</section>`;
const css=`@font-face{font-family:V;src:url(${f})}*{box-sizing:border-box;margin:0}body{width:600px;font:19px/1.1 V}
section{padding:24px 30px 6px;background:#c9c9c9;--p:#f6efdc;--t:#222;--a:#6b5c3f;--r:#7a6a4a;--g:#15703a;--m:#cfe6cf;--h:#111}.esc{background:#6b6b6b;--p:#1f1a1c;--t:#eee3cf;--a:#c4b49a;--r:#6f6259;--g:#46d98a;--m:#1d4a31;--h:#fff}
.lin{display:flex;gap:24px;align-items:flex-start;margin-bottom:24px}h3{font:bold 14px sans-serif;color:var(--h)}.op>p{font:12px/1.3 sans-serif;color:var(--h);margin:3px 0 10px}
.w{position:relative;padding:6px 0}.w:before,.w:after{content:"";position:absolute;left:0;right:0;height:6.5px;background:conic-gradient(from 135deg at 50% 0,var(--p) 90deg,transparent 0) 0 0/10px 6.5px}.w:before{top:0}.w:after{bottom:0;transform:scaleY(-1)}
.p{background:var(--p);color:var(--t);height:100%;padding:6px 12px;display:flex;flex-direction:column;overflow:hidden}
small{font-size:16px;color:var(--a)}.n{font-size:34px;line-height:.95;color:var(--g);white-space:nowrap}.m{font-size:29px}hr{border:0;border-top:1px dashed var(--r);margin:6px 0 5px;width:100%;flex:none}
.cab{display:flex;align-items:center;gap:8px}.cab>div{flex:1}.q{width:38px;height:38px;display:grid;place-items:center;flex:none}.q svg,.bt svg{display:block}.r{border:1.5px solid var(--r)}.v,.bt{background:var(--g);color:var(--p)}.p2{width:32px;height:32px}
.bt{flex:none;display:flex;gap:7px;align-items:center;justify-content:center;padding:7px}
.rola{flex:1;min-height:0;overflow:hidden;-webkit-mask:linear-gradient(#000 80%,transparent)}
.l{display:flex;align-items:baseline;white-space:nowrap;padding:1px 0}.l i{flex:1;border-bottom:1px dotted var(--r);margin:0 5px;opacity:.7}.l .s{border:0}b{font-weight:400;color:var(--g)}
.pi{margin-bottom:6px}.pi>small{display:block;line-height:.9}.g{margin-bottom:9px}.g .l{font-size:23px}
.li{display:flex;align-items:center;gap:10px;padding:4px 0 6px}.tr{border-bottom:1px dashed var(--r)}.nm{flex:1;min-width:0;font-size:22px;line-height:1}.nm small{display:block;line-height:1}.gr{font-size:32px;line-height:1}.md{font-size:25px;line-height:1}
.mt{background:linear-gradient(100deg,transparent 2%,var(--m) 4% 96%,transparent 98%);padding:3px 9px;border-radius:9px 3px 8px 4px;transform:rotate(-1.5deg)}
em{font-style:normal;width:34px;height:34px;border-radius:50%;color:#fff;display:grid;place-items:center;font-size:23px;flex:none}
.ba{height:5px;margin-top:3px;background:color-mix(in srgb,var(--r) 25%,transparent)}.ba u{display:block;height:100%;background:var(--g)}`;
(async()=>{const n=await chromium.launch({ executablePath: process.env.PW_CHROMIUM }),g=await n.newPage({viewport:{width:600,height:600},deviceScaleFactor:2});await g.setContent(`<style>${css}</style>${lado('cla')}${lado('esc')}`);await g.evaluate(()=>document.fonts.ready);
await (await g.$('.cla')).screenshot({path:__dirname+'/valor-claro.png'});await (await g.$('.esc')).screenshot({path:__dirname+'/valor-escuro.png'});await n.close()})();
