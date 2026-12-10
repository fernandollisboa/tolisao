// junta o Estúdio original com os modelos do tô lisa: um <script> a mais no fim, sem mexer no resto
const fs = require('fs'), path = require('path'), D = __dirname;
const NOMES = [['nota', 'tô lisa · nota'], ['comanda', 'tô lisa · comanda'], ['cobranca', 'tô lisa · cobrança Pix (lote)'], ['pago', 'tô lisa · recibo de pago (lote)'],
  ['mesa', 'tô lisa · plaquinha de mesa'], ['divulga-a', 'tô lisa · divulgação (cartaz)'], ['divulga-b', 'tô lisa · divulgação (lambe)'], ['lambe-faixas', 'tô lisa · lambe (faixas)'], ['lambe-crescendo', 'tô lisa · lambe (crescendo)'],
  ['lb-og3', 'tô lisa · lambe da prévia 1 (Lula)'], ['lb-og4', 'tô lisa · lambe da prévia 2 (diva)'], ['lb-og5', 'tô lisa · lambe da prévia 3 (gato)'], ['lb-og6', 'tô lisa · lambe da prévia 4 (racha a conta)'], ['lb-inicio', 'tô lisa · lambe da prévia 5 (tô lisa)']];
let diva = null; const mods = {};
for (const [arq, nome] of NOMES) {
  const d = JSON.parse(fs.readFileSync(path.join(D, 'modelos', `tolisa-${arq}.json`), 'utf8'));
  for (const i of d.items) { delete i.id; if (i.t === 'img') { diva = diva || i.src; if (i.src === diva) i.src = 'DIVA'; } }
  mods[nome] = d;
}
const js = `<script>
/* ===== Modelos do tô lisa (tolisa.com.br): nota, comanda, cobrança, recibo, plaquinha e divulgação ===== */
(function(){const DIVA=${JSON.stringify(diva)},TOLISA=${JSON.stringify(mods)};
const tp=$('#tpl'),og=document.createElement('optgroup');og.label='tô lisa';Object.keys(TOLISA).forEach(k=>{const o=document.createElement('option');o.textContent=k;og.appendChild(o)});tp.appendChild(og);
const abre=k=>{const d=JSON.parse(JSON.stringify(TOLISA[k]));d.items.forEach(i=>{i.id=uid();if(i.src==='DIVA')i.src=DIVA});doc=d;sel=null;extra=new Set();save();draw();panel()};
const antes=tp.onchange;tp.onchange=e=>{const k=e.target.value;if(!TOLISA[k])return antes(e);e.target.value='';if(doc.items.length&&!confirm('Substituir o layout atual?'))return;abre(k)};
if(!doc.items.length)abre('tô lisa · nota');
})();
</script>
`;
const html = fs.readFileSync(path.join(D, 'estudio-original.html'), 'utf8').replace('<title>Estúdio Térmica</title>', '<title>Estúdio Térmica · tô lisa</title>');
const i = html.lastIndexOf('</body>');
fs.writeFileSync(path.join(D, 'estudio-tolisa.html'), html.slice(0, i) + js + html.slice(i));
console.log('ok', (fs.statSync(path.join(D, 'estudio-tolisa.html')).size / 1024).toFixed(0), 'KB');
