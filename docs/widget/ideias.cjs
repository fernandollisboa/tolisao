const { chromium } = require('../../specs/_pw.cjs'), fs = require('fs');
const R=__dirname+'/../../', b=(f,m)=>`data:${m};base64,`+fs.readFileSync(R+f).toString('base64');
const diva=b('diva.webp','image/webp');
const balao='<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 4h18v12H11l-5 5v-5H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 9h10M7 12h6" stroke="currentColor" stroke-width="2"/></svg>';
const L=(q,v,c='')=>`<div class="l ${c}"><span>${q}</span><i></i><b>${v}</b></div>`;
const gira='<svg viewBox="0 0 24 24" width="18" height="18"><path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const I=(v,q,e)=>`<div class="it"><b>${v}</b><div><strong>${q}</strong><small>${e}</small></div></div>`;
const gente=I('240,00','Ana','praia')+I('140,50','Beto','churrasco')+I('59,50','Carolina','churrasco')+I('40,00','Duda','mercado');
const evs=I('240,00','praia','Ana')+I('200,00','churrasco','Beto, Carolina')+I('40,00','mercado','Duda');
const pilha=[['Ana','praia','240,00'],['Beto','churrasco','140,50'],['Carolina','churrasco','59,50'],['Duda','mercado','40,00']].map(([q,e,v])=>`<div class="pi">${L(q,v)}<small>${e}</small></div>`).join('');
const cab=(t)=>`<div class="cab"><div><small>${t}</small><div class="n">R$ 480,00</div></div><span class="r">${gira}</span><span class="bt verde">${balao} Claude</span></div><hr>`;
const op={
A:['1 · 2x1, mínimo','total e o botão do Claude',168,122,`<small>me devem</small><div class="n">R$ 480,00</div><small>4 pessoas</small><div class="bt verde larg">${balao} Claude</div>`],
B:['2 · 2x1, com lista','a lista rola; balão abre o Claude',168,122,`<div class="n m">R$ 480,00</div><hr><div class="rola">${L('Ana','240,00')+L('Beto','140,50')+L('Carolina','59,50')+L('Duda','40,00')}</div><div class="canto">${balao}</div>`],
C:['3 · 2x2, em pé','estreito, lista rolando',168,257,`<small>me devem</small><div class="n">R$ 480,00</div><hr><div class="rola">${pilha}</div><div class="bt verde larg">${balao} Claude</div>`],
F:['4 · 2x2, a diva','ficha no lugar da lista',168,257,`<div class="cen"><div class="ficha"><img src="${diva}"></div><small>4 pessoas me devem</small><div class="n">R$ 480,00</div></div><div class="bt larg" style="margin-bottom:6px">+ gasto</div><div class="bt verde larg">${balao} Claude</div>`],
D:['5 · 3x2, por pessoa','o do print com o teu: etiqueta, nome, evento; rola',258,257,cab('me devem')+`<div class="rola barrinha">${gente}</div>`],
E:['6 · 3x2, por evento','um evento por linha, com quem deve embaixo; rola',258,257,cab('me devem')+`<div class="rola barrinha">${evs}</div><div class="bt larg">+ gasto</div>`]};
const w=([t,d,x,y,h])=>`<div class="op"><h3>${t}</h3><p>${d}</p><div class="w" style="width:${x}px;height:${y}px"><div class="p">${h}</div></div></div>`;
const lado=c=>`<section class="${c}"><div class="dupla">${w(op.A)}${w(op.B)}</div><div class="dupla">${w(op.C)}${w(op.F)}</div>${w(op.D)}${w(op.E)}</section>`;
const css=`@font-face{font-family:V;src:url(${b('fonts/vt323.woff2','font/woff2')})}*{box-sizing:border-box;margin:0}body{display:flex;width:840px;font:18px/1.1 V}
section{width:420px;padding:24px 30px;background:#c9c9c9;--p:#f6efdc;--t:#222;--a:#6b5c3f;--r:#7a6a4a;--g:#15703a;--h:#111}.esc{background:#6b6b6b;--p:#1f1a1c;--t:#eee3cf;--a:#c4b49a;--r:#6f6259;--g:#46d98a;--h:#fff}
.dupla{display:flex;gap:20px}.op{margin-bottom:24px}h3{font:bold 13px sans-serif;color:var(--h)}.op>p{font:11px/1.3 sans-serif;color:var(--h);margin:3px 0 10px}.dupla .op{width:168px}.dupla h3{min-height:32px}.dupla p{min-height:29px}
.w{position:relative;padding:6px 0}.w:before,.w:after{content:"";position:absolute;left:0;right:0;height:6.5px;background:conic-gradient(from 135deg at 50% 0,var(--p) 90deg,transparent 0) 0 0/10px 6.5px}.w:before{top:0}.w:after{bottom:0;transform:scaleY(-1)}
.p{position:relative;background:var(--p);color:var(--t);height:100%;padding:6px 12px;display:flex;flex-direction:column;overflow:hidden}
small{font-size:16px;color:var(--a)}.n{font-size:34px;line-height:.95;color:var(--g);white-space:nowrap}hr{border:0;border-top:1px dashed var(--r);margin:5px 0;width:100%}
.l{display:flex;align-items:baseline;white-space:nowrap;padding:1px 0}.l i{flex:1;border-bottom:1px dotted var(--r);margin:0 5px;opacity:.6}.l b{font-weight:400;color:var(--g)}.t{font-size:21px}.ev{margin-bottom:4px}.ev small{display:block;font-size:15px}
.rola{flex:1;min-height:0;overflow:hidden;-webkit-mask:linear-gradient(#000 78%,transparent);position:relative}
.canto{position:absolute;right:8px;top:6px;width:36px;height:36px;border-radius:50%;background:var(--g);color:var(--p);display:grid;place-items:center}
.cen{text-align:center;flex:1}.ficha{width:52px;height:52px;border-radius:50%;margin:0 auto 2px;padding:5px;background:repeating-conic-gradient(#dff0e4 0 12.86deg,#15703a 0 25.71deg)}.ficha img{width:100%;border-radius:50%;display:block}
.bt{border:1.5px solid var(--t);padding:6px 9px;display:inline-flex;gap:6px;align-items:center;justify-content:center;white-space:nowrap}.verde,.cheio{background:var(--g);border-color:var(--g);color:var(--p)}
.tira{display:flex;align-items:center;gap:8px;height:100%}.tira>div{flex:1}.topo{display:flex;justify-content:space-between;align-items:baseline;font-size:22px}.topo b{font-weight:400;font-size:32px;line-height:.9;color:var(--g)}
.barra{display:flex;gap:8px;padding-top:4px}.fala{flex:1;border:1.5px solid var(--r);color:var(--a);padding:6px 9px;display:flex;gap:7px;align-items:center}
.larg{width:100%;margin-top:auto;flex:none}.m{font-size:28px;padding-right:34px}.cab{display:flex;align-items:center;gap:6px}.cab>div{flex:1}.cab .n{font-size:28px}.cab .bt{padding:7px 8px}.r{width:32px;height:34px;border:1.5px solid var(--r);display:grid;place-items:center}
.it{display:flex;gap:10px;align-items:center;margin:3px 0 9px}.it>b{font-weight:400;font-size:19px;min-width:66px;text-align:center;padding:6px 5px;border:1.5px solid var(--g);color:var(--g)}.it>div{min-width:0}.it strong{font-weight:400;font-size:21px;display:block;line-height:1}.it small{display:block;font-size:16px;line-height:1}
.pi{margin-bottom:6px}.pi small{display:block;line-height:.9}.barrinha:after{content:"";position:absolute;right:-6px;top:4px;width:3px;height:34px;background:var(--r)}.barrinha{overflow:visible;clip-path:inset(0 -8px 0 0)}.cen .ficha{width:92px;height:92px;margin:6px auto 8px;padding:9px}`;
(async()=>{const n=await chromium.launch({ executablePath: process.env.PW_CHROMIUM }),g=await n.newPage({viewport:{width:840,height:1260},deviceScaleFactor:2});await g.setContent(`<style>${css}</style>${lado('cla')}${lado('esc')}`);await g.evaluate(()=>document.fonts.ready);await g.screenshot({path:__dirname+'/ideias.png',fullPage:true});await n.close()})();
