const { chromium } = require('../../specs/_pw.cjs'), fs = require('fs');
const R=__dirname+'/../../',b=(f,m)=>`data:${m};base64,`+fs.readFileSync(R+f).toString('base64');
// desenho em pixels, 16 de largura, como a letra da nota
const px=l=>{const g=l.trim().split('\n').map(x=>x.trim()),w=Math.max(...g.map(x=>x.length)),h=g.length;let r='';g.forEach((x,y)=>[...x].forEach((c,i)=>{if(c==='#')r+=`<rect x="${i+(16-w)/2}" y="${y+(16-h)/2}" width="1.03" height="1.03"/>`}));return `<svg viewBox="0 0 16 16" fill="currentColor">${r}</svg>`};
const LAPIS=px(`.........##..
........####.
.......##.###
......##...##
.....##...##.
....##...##..
...##...##...
..##...##....
.##...##.....
.##..##......
.#####.......
.###.........`);
const lap=`<span class="q">${LAPIS}</span>`,ter=`<span class="q">${px(`##..........
###.........
.###........
..###.......
...###......
..###.......
.###........
###...######
##....######`)}</span>`,fic=`<span class="q fi"><img src="${b('diva.webp','image/webp')}"></span>`;
const fil=`<span class="q fi"><img src="${b('diva.webp','image/webp')}"><i>${LAPIS}</i></span>`;
const gira='<svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const T='<div class="n">R$ 480,00</div>',hr='<hr>';
const lin=[['Ana','240,00'],['Beto','140,50'],['Carolina','59,50'],['Duda','40,00']].map(([q,v])=>`<div class="ln"><span>${q}</span><u></u><b>${v}</b></div>`).join('');
const cel=(t,d,cab,risco)=>`<div class="c"><h3>${t}</h3><p>${d}</p><div class="w"><div class="p"><div class="cb">${cab}</div>${risco}<div class="ro">${lin}</div></div></div></div>`;
const cima='<div><small>me devem</small>'+T+'</div>',so='<div>'+T+'</div>',meio='<div class="rs"><small>me devem</small></div>';
const P=[['Ana','praia','240,00'],['Beto','churrasco','140,50']].map(([q,e,v])=>`<div class="gr"><div>${q}<small>${e}</small></div><b>${v}</b></div>`).join('');
const maior=(t,x)=>`<div class="c g"><h3>${t}</h3><div class="w"><div class="p"><div class="cb">${cima}<span class="q ou">${gira}</span>${x}</div>${hr}<div class="ro">${P}</div></div></div></div>`;
const dv=x=>`<span class="q sd"><img src="${b('diva.webp','image/webp')}">${x}</span>`,lp=`<i>${LAPIS}</i>`;
// cada desenho com o tamanho certo pra pixel cair em pixel
const arte=(l,z)=>{const g=l.split('\n'),w=Math.max(...g.map(x=>x.length)),h=g.length,k=z||(w<12?2:1.5);return `<svg style="width:${w*k}px;height:${h*k}px" viewBox="0 0 ${w} ${h}" fill="currentColor">${g.map((l,y)=>[...l].map((c,x)=>c==='#'?`<rect x="${x}" y="${y}" width="1" height="1"/>`:'').join('')).join('')}</svg>`};
const S=[
['A · a de hoje, em pixel','a ponta em L, igual à atual',arte(`....#####...##
..#########.##
.####...######
.##.......####
###.....######
##......######
##............
##............
##..........##
###........###
.##........##.
.####....####.
..##########..
....######....`)],
['B · fina','traço de um pixel, mais leve',arte(`....#####...#
..##.....##.#
.#.........##
.#..........#
#.......#####
#............
#............
#............
#...........#
.#.........#.
.#.........#.
..##.....##..
....#####....`)],
['C · ponta cheia','a ponta é um triângulo',arte(`....#####....#
..#########.##
.####...######
.##......#####
###.....######
##.....#######
##............
##............
##..........##
###........###
.##........##.
.####....####.
..##########..
....######....`)],
['D · gordinha','menos pixels, cada um maior',arte(`..#####..#
.#######.#
###...####
##.....###
##...#####
##........
##......##
###....###
.########.
..######..`)],
['E · duas meias-voltas','redonda, uma ponta de cada lado',arte(`....#####....#
..#########.##
.####...######
.##......#####
##......######
##............
..............
..............
............##
######......##
#####......##.
######...####.
##.#########..
#....#####....`)],
['F · a A, miudinha','do tamanho da de hoje',arte(`....#####...##
..#########.##
.####...######
.##.......####
###.....######
##......######
##............
##............
##..........##
###........###
.##........##.
.####....####.
..##########..
....######....`,1)],
['G · quase fechada','volta inteira, ponta pra baixo',arte(`....######......
..##########....
.####....####...
.##........##...
##..........##..
##..........##..
##........######
##.........####.
##..........##..
##..............
.##........##...
.####....####...
..##########....
....######......`)],
];
const diva=dv(lp),B=(x,k='')=>`<span class="q ou ${k}">${x}</span>`;
const W=(t,d,cab,risco=hr,fim='')=>`<div class="c g"><h3>${t}</h3><p>${d}</p><div class="w"><div class="p"><div class="cb">${cab}</div>${risco}<div class="ro">${P}</div>${fim}</div></div></div>`;
const hora=(x,k='')=>`<div class="rs hr ${k}"><small>às 14:32</small>${x}</div>`;
const V=[['0 · hoje','a que tá ganhando',gira],...S].map(([t,d,x])=>`<div class="par">${W(t,d,cima+B(x)+diva)}<div class="lupa">${x}</div></div>`);
const tudo=[0,2,4,6].map(i=>`<div class="fila">${V[i]}${V[i+1]}</div>`).join('');
const css=`@font-face{font-family:V;src:url(${b('fonts/vt323.woff2','font/woff2')})}*{box-sizing:border-box;margin:0}body{width:588px;font:19px/1.1 V}
section{padding:22px 24px 4px;background:#c9c9c9;--p:#f6efdc;--t:#222;--a:#6b5c3f;--g:#15703a;--h:#111;}.esc{background:#6b6b6b;--p:#1f1a1c;--t:#eee3cf;--a:#c4b49a;--g:#46d98a;--h:#fff}
.c{margin-bottom:20px}h3{font:bold 14px sans-serif;color:var(--h)}p{font:12px/1.3 sans-serif;color:var(--h);margin:2px 0 8px;white-space:nowrap}
.w{position:relative;padding:6px 0}.w:before,.w:after{content:"";position:absolute;left:0;right:0;height:6.5px;background:conic-gradient(from 135deg at 50% 0,var(--p) 90deg,transparent 0) 0 0/10px 6.5px}.w:before{top:0}.w:after{bottom:0;transform:scaleY(-1)}
.p{background:var(--p);padding:6px 12px;display:flex;align-items:center;gap:8px}.p>div{flex:1}small{font-size:16px;color:var(--a)}.n{font-size:29px;line-height:.95;color:var(--g);white-space:nowrap}
.w{height:122px}.p{height:100%;display:flex;flex-direction:column;align-items:stretch;gap:0;overflow:hidden}.p>div{flex:none}.cb{display:flex;align-items:center;gap:8px}.cb>div{flex:1}.cb small{display:block;line-height:1}hr{border:0;border-top:1px dashed var(--a);margin:6px 0 4px}.rs{display:flex;align-items:center;gap:6px;margin:2px 0 1px}.rs small{line-height:1}.rs:after{content:"";flex:1;border-top:1px dashed var(--a)}
.p>.ro{flex:1;min-height:0;overflow:hidden;-webkit-mask:linear-gradient(#000 calc(100% - 20px),transparent)}.ln{display:flex;align-items:baseline;color:var(--t);line-height:19px}.ln u{flex:1;border-bottom:1px dotted var(--a);margin:0 5px}.ln b{font-weight:400;color:var(--g)}
.p .q{width:32px;height:32px;position:relative}.p .q svg{width:19px;height:19px}.p .q img{width:28px;height:28px}.q i{position:absolute;right:-5px;bottom:-4px;width:17px;height:17px;border-radius:50%;background:var(--g);border:1.5px solid var(--p);display:grid;place-items:center}.p .q i svg{width:11px;height:11px}
.fila{display:flex;gap:24px}.fila .c{width:168px;margin-right:90px}.fila .g{width:258px;margin-right:0}.c p:empty{display:none}h3{margin-bottom:8px}.g .w{height:165px}.g .q{width:40px;height:40px}.g .q svg{width:24px;height:24px}.g .n{font-size:34px}.ou{background:none!important;border:1.5px solid var(--a);color:var(--t)!important}.g .ou svg{width:20px;height:20px}
.gr{display:flex;align-items:center;color:var(--t);font-size:22px;line-height:1;padding:4px 0;border-bottom:1px dashed var(--a)}.gr div{flex:1}.gr small{display:block}.gr b{font-weight:400;font-size:32px;color:var(--g)}
.p .fi{background:repeating-conic-gradient(#dff0e4 0 12.86deg,#15703a 0 25.71deg);width:36px;height:36px;margin:-2px}.p .fi img{width:27px;height:27px}.g .p .fi{width:44px;height:44px}.g .p .fi img{width:33px;height:33px}
.g .p .q i{width:21px;height:21px;right:-6px;bottom:-5px}.g .p .q i svg{width:14px;height:14px}h3{white-space:nowrap}.g .sd img{width:35px!important;height:35px!important}.nu{border:0!important}.g .p .nu svg{width:26px;height:26px}.g .p>.hr{margin:5px 0 2px}.hr:after{order:1}.hr em{order:2}em{color:var(--a);display:inline-block}em svg{width:16px;height:16px;display:block;shape-rendering:crispEdges}.cb .jt{display:flex;gap:6px;align-items:center}.g .p .ou svg{width:22px;height:22px}.par{position:relative}.lupa{position:absolute;right:0;top:-6px;color:var(--h)}.lupa svg{height:42px!important;width:auto!important;display:block;shape-rendering:crispEdges}.g .w{height:112px!important}.l{grid-column:1/3;width:270px}.pi{background:var(--g);color:var(--p);height:40px;border-radius:20px;padding:0 14px;display:flex;gap:6px;align-items:center;font-size:22px;white-space:nowrap}.pi svg{width:24px;height:24px;shape-rendering:crispEdges}.q{width:40px;height:40px;border-radius:50%;background:var(--g);color:var(--p);display:grid;place-items:center;flex:none}.q svg{width:24px;height:24px;display:block;shape-rendering:crispEdges}.q img{width:34px;height:34px;border-radius:50%;display:block}`;
(async()=>{const n=await chromium.launch({ executablePath: process.env.PW_CHROMIUM }),g=await n.newPage({viewport:{width:588,height:300},deviceScaleFactor:2});await g.setContent(`<style>${css}</style><section class="esc">${tudo}</section><section class="cla">${tudo}</section>`);await g.evaluate(()=>document.fonts.ready);for(const k of ['esc','cla'])await (await g.$('.'+k)).screenshot({path:__dirname+'/seta-'+{esc:'escuro',cla:'claro'}[k]+'.png'});await n.close()})();
