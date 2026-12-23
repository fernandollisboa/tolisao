// as regras do CLAUDE.md que dá pra conferir lendo arquivo, sem navegador.
// `npm run regras` roda no CI antes dos testes: é o que a IA (ou a gente) esquece
// e nenhum cenário pega, porque validação de banco não vira cenário.
// Cada regra é sim ou não: nada de limite que alguém sobe pra passar.
const fs = require('fs'), path = require('path');

const raiz = path.join(__dirname, '..');
const le = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const html = le('index.html'), app = le('app.js'), banco = JSON.parse(le('database.rules.json'));
const falhas = [];
const regra = (nome, erro) => { if (erro) falhas.push(`✗ ${nome}\n    ${erro}`); else console.log(`✓ ${nome}`); };

// ---------- CSP: script só do próprio site e do Cloudflare Web Analytics, conexão só com o firebase, a API do aviso e o Cloudflare ----------
{
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/)?.[1] || '';
  const dir = Object.fromEntries(csp.split(';').map(d => d.trim().split(/\s+/)).filter(d => d[0]).map(([k, ...v]) => [k, v]));
  const pode = { 'default-src': ["'self'"], 'script-src': ["'self'", /^'sha256-/, 'https://static.cloudflareinsights.com'], 'connect-src': ["'self'", 'https://*.firebaseio.com', 'https://tolisa-api.fernando-costa-fd0.workers.dev', 'https://cloudflareinsights.com'] };
  const errados = Object.entries(pode).flatMap(([k, ok]) => !dir[k] ? [`falta ${k}`]
    : dir[k].filter(v => !ok.some(o => typeof o === 'string' ? o === v : o.test(v))).map(v => `${k} ${v}`));
  regra('a CSP só roda script do site e do Cloudflare e só fala com o firebase, a API e o Cloudflare', !csp ? 'não achei o <meta> da CSP no index.html' : errados.join('; '));
}

// ---------- CSP: cada <script> em linha do index.html roda pelo sha256 dele, e a CSP não libera hash de script que saiu ----------
// o do tema (no <head>) e o do fim. O deploy (pages.yml) troca todo ?v= do index.html pelo SHA: em linha, quebraria o hash
{
  const { createHash } = require('crypto');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/)?.[1] || '';
  const liberados = [...csp.matchAll(/'(sha256-[^']+)'/g)].map(m => m[1]);
  const emLinha = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const hashes = emLinha.map(t => 'sha256-' + createHash('sha256').update(t, 'utf8').digest('base64'));
  const erros = [
    ...hashes.filter(h => !liberados.includes(h)).map(h => `script em linha sem o hash na CSP: ponha '${h}'`),
    ...liberados.filter(h => !hashes.includes(h)).map(h => `a CSP libera '${h}', que não é de nenhum script em linha`),
    ...emLinha.filter(t => t.includes('?v=')).map(() => 'script em linha com ?v=: o deploy troca e o hash quebra'),
  ];
  regra('os <script> em linha rodam pelo sha256 deles na CSP', erros.join('; '));
}

// ---------- banco: .read/.write só abaixo de um $curinga ----------
// `.read` em `rooms` faria `GET /rooms.json` baixar o banco inteiro; o mesmo vale pra `pix`
{
  const soltos = [];
  const anda = (no, caminho) => {
    for (const [k, v] of Object.entries(no)) {
      if ((k === '.read' || k === '.write') && v !== false && !caminho.some(c => c.startsWith('$'))) soltos.push(`${caminho.join('/') || 'raiz'} tem ${k}`);
      else if (v && typeof v === 'object') anda(v, [...caminho, k]);
    }
  };
  anda(banco.rules, []);
  regra('o banco não deixa listar salas nem chaves pix', soltos.length && soltos.join('; '));
  // do pix só a chave se lê: quem lê o tok troca a chave pix dos outros
  const lidos = [];
  const pix = (no, caminho) => { for (const [k, v] of Object.entries(no)) {
    if (k === '.read' && v !== false && caminho.at(-1) !== 'key') lidos.push(`pix/${caminho.join('/')} tem .read`);
    else if (v && typeof v === 'object') pix(v, [...caminho, k]); } };
  pix(banco.rules.pix || {}, []);
  regra('o tok do pix não se lê', lidos.join('; '));
  // visitas é só um +1 por dia: ninguém lista, ninguém apaga (.validate não roda em delete), ninguém pula de 1000 em 1000
  const vis = banco.rules.visitas, dia = vis?.$dia || {}, erros = [];
  if (!vis) erros.push('não achei visitas no database.rules.json');
  else {
    if (JSON.stringify(vis).includes('".read"')) erros.push('visitas tem .read');
    if (!/newData\.exists\(\)/.test(dia['.write'] || '')) erros.push('o .write de visitas/$dia não exige newData.exists()');
    if (!(dia['.validate'] || '').includes('data.val() + 1')) erros.push('o .validate de visitas/$dia não exige data.val() + 1');
  }
  regra('visitas só se soma', erros.join('; '));
}

// ---------- pix: o banco aceita o que o app no ar grava, e só isso ----------
// as regras sobem junto com o site (regras.yml): aparelho com tok velho (4 × uid() do Math.random,
// 8 letras ou menos cada) ou que apaga a chave gravando key '' não pode levar 401.
// o tok fica sem formato nem tamanho: os do tempo do racha:<sala>:pixtok:<pessoa> migraram como estavam,
// e o histórico não diz como eles eram. Barrar um travaria a chave de quem tem só ele
// Roda as expressões do database.rules.json como o Firebase: .write no nó, .validate em cada nó escrito
{
  const erros = [];
  const { podeGravar } = require('./_avalia.cjs');
  // o PUT do putPix() no nó da pessoa, com o que já estava lá (`antes`)
  const grava = (sala, pessoa, antes, novo) => podeGravar(banco, { pix: { [sala]: { [pessoa]: antes } } }, ['pix', sala, pessoa], novo);
  const sala = 'ab'.repeat(32), tok = 'a1'.repeat(16), velho = 'k3j9x0q2'.repeat(4), curto = 'q2';
  const casos = [
    ['cadastra a chave', true, sala, 'k3j9x0q2', null, { key: '+5571987654321', tok }],
    ['troca com o mesmo tok', true, sala, 'k3j9x0q2', { key: '+5571987654321', tok }, { key: 'eu@exemplo.com', tok }],
    ['apaga gravando key vazia', true, sala, 'k3j9x0q2', { key: 'eu@exemplo.com', tok }, { key: '', tok }],
    ['outro aparelho cadastra depois de apagada', true, sala, 'k3j9x0q2', { key: '', tok }, { key: '+5571987654321', tok: velho }],
    ['tok velho de 4 × uid()', true, sala, 'k3j9x0q2', { key: 'x@y.z', tok: velho }, { key: '', tok: velho }],
    ['tok velho curto (Math.random raso)', true, sala, 'k3j9x0q2', null, { key: 'x@y.z', tok: curto }],
    ['chave aleatória', true, sala, 'k3j9x0q2', null, { key: '123e4567-e89b-12d3-a456-426614174000', tok }],
    ['e-mail de 80', true, sala, 'k3j9x0q2', null, { key: 'a'.repeat(70) + '@exemplo.c', tok }],
    ['tok de outro aparelho', false, sala, 'k3j9x0q2', { key: 'x@y.z', tok }, { key: 'meu@golpe.com', tok: velho }],
    ['e-mail de 81', false, sala, 'k3j9x0q2', null, { key: 'a'.repeat(71) + '@exemplo.c', tok }],
    ['sala fora do hash', false, 'bailedamada', 'k3j9x0q2', null, { key: 'x@y.z', tok }],
    ['pessoa fora do id', false, sala, 'Fulano', null, { key: 'x@y.z', tok }],
    ['tok migrado fora do formato', true, sala, 'k3j9x0q2', { key: 'x@y.z', tok: 'tok-de-outro-aparelho' }, { key: '', tok: 'tok-de-outro-aparelho' }],
    ['tok migrado comprido', true, sala, 'k3j9x0q2', null, { key: 'x@y.z', tok: tok.repeat(3) }],
    ['tok que não é texto', false, sala, 'k3j9x0q2', null, { key: 'x@y.z', tok: 123 }],
    ['campo a mais', false, sala, 'k3j9x0q2', null, { key: 'x@y.z', tok, lixo: 'x'.repeat(1000) }],
    ['sem tok', false, sala, 'k3j9x0q2', null, { key: 'x@y.z' }],
  ];
  for (const [nome, ok, s, p, antes, novo] of casos) {
    let deu;
    try { deu = grava(s, p, antes, novo); } catch (e) { deu = `erro: ${e.message}`; }
    if (deu !== ok) erros.push(`${nome}: esperava ${ok ? 'aceitar' : 'recusar'}, ${deu === true ? 'aceitou' : deu === false ? 'recusou' : deu}`);
  }
  regra('o pix aceita o que o app grava e recusa o resto', erros.join('; '));
}

// ---------- clean() e .validate de rooms/$room contam o mesmo ----------
{
  const sala = banco.rules.rooms.$room, pessoa = sala.people.$i, item = sala.expenses.$i;
  const limite = v => +(v['.validate'].match(/length <= (\d+)/)?.[1] ?? NaN);
  const corpo = app.match(/function clean\(d\)\s*\{[\s\S]*?\n {2}\}/)?.[0] || '';
  const pares = [
    ['nome do evento', limite(sala.name), /str\(d\.name, (\d+)\)/],
    ['nome da pessoa', limite(pessoa.name), /str\(p\.name, (\d+)\)/],
    ['descrição do item', limite(item.desc), /str\(e\.desc, (\d+)\)/],
    ['quem anotou', limite(item.by), /str\(e\.by, (\d+)\)/],
  ];
  const errados = pares.map(([nome, banco, re]) => {
    const cod = +(corpo.match(re)?.[1] ?? NaN);
    return cod === banco ? null : `${nome}: banco ${banco}, clean() ${Number.isNaN(cod) ? 'não achei' : cod}`;
  }).filter(Boolean);
  // quantos dividem um gasto: o banco conta pelo índice do among ({1,2} → 100), o app pelo RACHA_MAX
  const digitos = +(item.among.$j['.validate'].match(/\{1,(\d)\}/)?.[1] ?? NaN), racha = +(app.match(/const RACHA_MAX = (\d+)/)?.[1] ?? NaN);
  if (racha !== 10 ** digitos) errados.push(`quantos dividem: banco ${10 ** digitos}, RACHA_MAX ${Number.isNaN(racha) ? 'não achei' : racha}`);
  if (!/among\.length <= RACHA_MAX/.test(corpo)) errados.push('clean() não confere o among com o RACHA_MAX');
  const idApp = app.match(/const okId = [^\n]*?(\/\^\[[^/]+\/)/)?.[1];
  const idsBanco = [...new Set([...JSON.stringify(banco).matchAll(/matches\((\/\^\[a-z[^)]+)\)/g)].map(m => m[1]))];
  if (!idApp) errados.push('não achei o okId no app.js');
  else if (idsBanco.some(r => r !== idApp)) errados.push(`id: okId ${idApp}, banco ${idsBanco.join(' ')}`);
  regra('clean() corta no mesmo tamanho que o banco valida', !corpo ? 'não achei o clean() no app.js' : errados.join('; '));
  // campo do item que o banco aceita e o clean() descarta some no primeiro sync; o contrário,
  // o clean() guardando o que o banco recusa, trava o PUT do evento inteiro
  const doBanco = Object.keys(item).filter(k => !k.startsWith('$') && !k.startsWith('.'));
  const doClean = [...corpo.matchAll(/\bo\.(\w+) =/g)].map(m => m[1]).filter(k => !(k in sala.gone.$i));
  const faltam = [...doBanco.filter(k => !new RegExp(`\\be\\.${k}\\b`).test(corpo)).map(k => `${k}: o banco aceita, clean() descarta`),
    ...doClean.filter(k => !doBanco.includes(k)).map(k => `${k}: clean() guarda, o banco recusa`)];
  regra('clean() e o banco aceitam os mesmos campos no item', faltam.join('; '));
  // o mesmo pro item apagado: campo do gone que o banco aceita e o clean() não lê some no sync
  const doGone = Object.keys(sala.gone.$i).filter(k => !k.startsWith('$') && !k.startsWith('.'));
  regra('clean() lê todo campo do item apagado que o banco aceita',
    doGone.filter(k => !new RegExp(`\\bg\\.${k}\\b`).test(corpo)).map(k => `${k}: o banco aceita, clean() descarta`).join('; '));
}

// ---------- o sumário do app.js lista as seções, na ordem ----------
// cada seção é um `// #region nome` (o editor dobra) seguido do `// ---------- nome ----------`
{
  const linhas = app.split('\n'), erros = [];
  const ini = linhas.findIndex(l => l.startsWith('  //   ')), sumario = [];
  for (let i = ini; i >= 0 && linhas[i]?.startsWith('  //   '); i++) sumario.push(linhas[i].slice(7));
  const listadas = sumario.join(' ').split('→').map(s => s.trim()).filter(Boolean);
  const secoes = [];
  let aberta = false;
  linhas.forEach((l, i) => {
    const r = l.match(/^\s*\/\/ #(region|endregion)\b ?(.*)$/);
    if (!r) { if (/^\s*\/\/ -{10} /.test(l) && !/#region /.test(linhas[i - 1])) erros.push(`app.js:${i + 1} tem "// ----------" sem #region em cima`); return; }
    if (r[1] === 'region') { if (aberta) erros.push(`app.js:${i + 1} abre "${r[2]}" sem fechar a anterior`); aberta = true; secoes.push(r[2].trim()); }
    else { if (!aberta) erros.push(`app.js:${i + 1} fecha sem abrir`); aberta = false; }
  });
  if (aberta) erros.push('a última #region não fecha');
  const difere = listadas.length !== secoes.length || listadas.some((s, i) => s !== secoes[i]);
  if (difere) erros.push(`sumário: ${listadas.join(' → ') || 'não achei'}\n    seções: ${secoes.join(' → ')}`);
  regra('o sumário do app.js lista as seções, na ordem', erros.join('; '));
}

// ---------- imagens do link abaixo de ~300 KB, senão o WhatsApp ignora ----------
// o index.html e cada pasta de preview (semverba, sextou, fiado, pago, quitado: as que o shareUrl() monta; en, a do inglês; c/h, c/i, c/j dos links velhos)
{
  const pastas = ['', 'semverba/', 'sextou/', 'fiado/', 'c/h/', 'c/i/', 'c/j/', 'pago/', 'quitado/', 'en/'];
  const erros = pastas.map(d => {
    const arq = d + 'index.html';
    if (!fs.existsSync(path.join(raiz, arq))) return `${arq} não existe`;
    const og = le(arq).match(/property="og:image" content="https:\/\/tolisa\.com\.br\/([^"]+)"/)?.[1];
    if (!og) return `não achei o og:image no ${arq}`;
    if (!fs.existsSync(path.join(raiz, og))) return `${og} não existe`;
    const kb = fs.statSync(path.join(raiz, og)).size / 1024;
    return kb > 300 && `${og} tem ${kb.toFixed(0)} KB, o WhatsApp ignora acima de ~300`;
  }).filter(Boolean);
  regra('as imagens do link cabem no WhatsApp', erros.join('; '));
}

// ---------- link sem href é botão: sem role e tabindex o teclado e o leitor de tela não chegam nele ----------
{
  const soltos = [['index.html', html], ['app.js', app]].flatMap(([f, txt]) => (txt.match(/<a\b[^>]*>/g) || [])
    .filter(a => !/\bhref=/.test(a) && !(/role="button"/.test(a) && /tabindex="0"/.test(a))).map(a => `${f}: ${a}`));
  regra('todo <a> sem href tem role="button" e tabindex="0"', soltos.join('; '));
}

// ---------- o que faz papel de botão chega pelo teclado: Tab, Enter e Espaço ----------
// o que não é <button> (o tema do pé da nota, a linha dos itens, o guardar com a digital, as linhas da lista) leva
// role="button": sem tabindex o Tab pula ele, e sem o keydown global o Enter e o Espaço caem no vazio
{
  const soltos = [['index.html', html], ['app.js', app]].flatMap(([f, txt]) => (txt.match(/<[a-z]+\b[^>]*\brole="button"[^>]*>/g) || [])
    .filter(t => !/\btabindex="0"/.test(t)).map(t => `${f}: ${t.slice(0, 80)}`));
  const tecla = [...app.matchAll(/addEventListener\('keydown', \(ev\) => \{([\s\S]*?)\n {2}\}\);/g)].some(([, c]) =>
    /'Enter'/.test(c) && /' '/.test(c) && /matches\?\.\('\[role="button"\]'\)/.test(c) && /\.click\(\)/.test(c));
  regra('todo role="button" pega o foco do Tab, e Enter e Espaço fazem o mesmo que o toque',
    [...soltos.map(s => `sem tabindex="0": ${s}`), ...(tecla ? [] : ['o app.js não tem o keydown que faz Enter e Espaço clicarem todo [role="button"]'])].join('; '));
}

// ---------- flag em teste nasce desligada e liga no ?testes ----------
// coisa meio pronta (a digital, a galera, o modo mesa) fica desligada pra todo mundo; quem testa liga no aparelho
// pelo link dela ou por todas de uma vez com o ?testes. Flag ligada pra todo mundo já não é teste: sai do código
{
  const flags = [...app.matchAll(/^\s*const ([A-Z]+) = (true|false);/gm)];
  const testes = /q\.has\('testes'\)/.test(app) && /const emTeste = \(\) => device\(\)\.testesOn === true/.test(app);
  const erros = [
    ...(testes ? [] : ['o app.js não liga o testesOn pelo ?testes']),
    ...flags.filter(([, , v]) => v !== 'false').map(([, n]) => `${n} está ligada pra todo mundo`),
    ...flags.filter(([, n]) => !new RegExp(`\\b${n} \\|\\| emTeste\\(\\)`).test(app)).map(([, n]) => `${n} não liga com o ?testes (falta o "${n} || emTeste()")`),
  ];
  regra('toda flag em teste nasce desligada e liga no ?testes', erros.join('; '));
}

// ---------- botão só de símbolo diz o que faz pro leitor de tela ----------
// o ✕ lido em voz alta é "multiplicação x": quem ouve a tela precisa do aria-label. E o ✕ de cada linha (tirar
// alguém da lista, excluir um gasto, esquecer um evento) diz de quem é: "tirar Lia", não só "tirar"
{
  const erros = [['index.html', html], ['app.js', app]].flatMap(([f, txt]) => [...txt.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].flatMap(([b, atrs, dentro]) => {
    // o ${ÍCONE} em maiúscula é desenho; o resto interpolado (${esc(p.name)}, ${okLabel}) é texto
    // o texto é o que fica fora das tags (lido, não limpo: aqui nada vai pra tela)
    const texto = (dentro.match(/(?:^|>)[^<]*/g) || []).join('').replace(/\$\{[A-Z_]+\}|&[a-z]+;|>/g, '').trim();
    if (/\p{L}|\$\{/u.test(texto)) return [];
    const rotulo = atrs.match(/aria-label="([^"]*)"/)?.[1];
    if (!rotulo) return [`${f}: ${b.slice(0, 80)} sem aria-label`];
    return /\bdata-[a-z-]+="\$\{/.test(atrs) && !rotulo.includes('${') ? [`${f}: ${b.slice(0, 80)} não diz de quem é no aria-label`] : [];
  }));
  regra('botão só de símbolo tem aria-label, e o de cada linha diz de quem é', erros.join('; '));
}

// ---------- no dedo o ✔ do acerto é fácil de acertar, no mouse não sobra área ----------
// a Apple pede 44px de alvo: o botão de 26px cresce por um :after invisível, só no @media (pointer:coarse), senão
// no mouse a área maior acendia o hover longe do botão, em cima da linha vizinha
{
  const css = le('style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const ini = css.indexOf('@media (pointer:coarse){');
  let fim = ini, fundo = 0;
  if (ini >= 0) for (let i = css.indexOf('{', ini); i < css.length; i++) { if (css[i] === '{') fundo++; else if (css[i] === '}' && !--fundo) { fim = i; break; } }
  const dedo = ini >= 0 ? css.slice(ini, fim) : '', fora = css.slice(0, Math.max(ini, 0)) + css.slice(fim);
  const altura = +css.match(/#mineRows button\.ico\.ok\{[^}]*?\bheight:(\d+)px/)?.[1];
  const sobra = +dedo.match(/#mineRows \.dupla>button\.ico:after\{inset:-(\d+)px/)?.[1];
  const erros = [];
  if (!dedo) erros.push('não achei o @media (pointer:coarse) no style.css');
  else if (!altura || !sobra) erros.push('não achei a altura do ✔ (#mineRows button.ico.ok) ou a sobra dele no dedo (#mineRows .dupla>button.ico:after{inset:-Npx …})');
  else if (altura + 2 * sobra < 44) erros.push(`no dedo o ✔ tem ${altura} + 2×${sobra} = ${altura + 2 * sobra}px de alvo, menos de 44`);
  if (/button\.ico:after[^{]*\{[^}]*content/.test(fora)) erros.push('o :after do button.ico ganha área fora do @media (pointer:coarse): no mouse ela acende a linha vizinha');
  regra('no dedo o ✔ do acerto tem 44px de alvo, no mouse não cresce', erros.join('; '));
}

// ---------- o site só publica o que está no .github/publica.txt, e nada que as páginas pedem fica de fora ----------
// o pages.yml copia a lista pro _site e sobe só ele: arquivo que o site pede e ninguém pôs na lista dá 404 no ar,
// e os testes não pegam, porque servem o repo inteiro. Confere cada src/href/url() e cada 'arquivo.ext' das páginas publicadas
{
  const lista = le('.github/publica.txt').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  const erros = lista.filter(f => !fs.existsSync(path.join(raiz, f))).map(f => `${f} está na lista e não existe`);
  const todos = f => fs.statSync(path.join(raiz, f)).isDirectory() ? fs.readdirSync(path.join(raiz, f)).flatMap(n => todos(`${f}/${n}`)) : [f];
  const publicados = new Set(lista.filter(f => fs.existsSync(path.join(raiz, f))).flatMap(todos));
  const pede = /(?:src|href)="([^"]+)"|url\(\s*['"]?([^'")]+)|content="https:\/\/tolisa\.com\.br\/([^"]*)"|['"`]([\w./-]+\.(?:png|jpe?g|webp|svg|gif|ico|woff2|js|css|json|html))['"`?]/g;
  for (const f of publicados) {
    if (!/\.(html|js|css|json)$/.test(f)) continue;
    for (const m of le(f).matchAll(pede)) {
      const ref = m[1] ?? m[2] ?? (m[3] !== undefined ? '/' + m[3] : m[4]);
      if (/^(#|%23|[a-z]+:|\/\/)|\$\{/.test(ref)) continue; // âncora, url(#id) do svg embutido, outro site, template
      let alvo = path.posix.normalize(ref.startsWith('/') ? ref.slice(1) : path.posix.join(path.posix.dirname(f), ref)).replace(/[?#].*$/, '');
      if (alvo === '.' || alvo.endsWith('/')) alvo = alvo.replace(/^\.\/?$/, '') + 'index.html';
      if (!publicados.has(alvo)) erros.push(`${f} pede ${ref}, e ${alvo} não vai pro ar`);
    }
  }
  regra('o site publica tudo que as páginas pedem', [...new Set(erros)].join('; '));

  // link interno das páginas chega onde diz: o arquivo existe e o #pedaço é o id de alguma coisa nele. #id errado não dá
  // erro nenhum no navegador, o clique só não faz nada
  // o comentário entra na busca só pra ser pulado inteiro
  const attrs = (f, nomes) => [...le(f).matchAll(new RegExp(`<!--[\\s\\S]*?-->|\\s(?:${nomes})=["']([^"']*)["']`, 'g'))].map(m => m[1]).filter(v => v !== undefined);
  const mortos = [...publicados].filter(f => f.endsWith('.html')).flatMap(f =>
    attrs(f, 'src|href').map(ref => {
      const url = new URL(ref, `https://tolisa.com.br/${f}`);
      if (url.origin !== 'https://tolisa.com.br') return null; // outro site, mailto:, data:
      const alvo = decodeURIComponent(url.pathname).slice(1).replace(/(^|\/)$/, '$1index.html');
      if (!fs.existsSync(path.join(raiz, alvo))) return `${f} aponta pra ${ref}, e ${alvo} não existe`;
      const id = decodeURIComponent(url.hash.slice(1));
      return id && alvo.endsWith('.html') && !attrs(alvo, 'id').includes(id) ? `${f} aponta pra ${ref}, e ${alvo} não tem id="${id}"` : null;
    }).filter(Boolean));
  regra('todo link interno das páginas chega em algum lugar', [...new Set(mortos)].join('; '));
}

// ---------- cenário fala do que a pessoa vê: palavra de implementação não entra no .feature (specs/CLAUDE.md) ----------
// olha título e passo; descrição, """ (o texto da tela) e tabela ficam de fora. precisou da palavra? o teste é de unidade.
// sem lista de exceção: se casou, o cenário é que muda (#432)
{
  const palavras = /\b(banco|firebase|localstorage|sessionstorage|gavetas?|cache|service worker|tok|token|json|secrets?|cron|fetch|seletor)\b|\d+px\b|\bdata-[a-z]+|#[a-z][a-zA-Z]+\b|\b(responde|recusa com) \d{3}\b/i;
  const siglas = /\b(KV|GET|POST|PUT|PATCH|DELETE|CORS|VAPID|ES256|DER|CBOR|JWT|rpId)\b/; // maiúscula: "se der" não é DER
  const pode = /app do banco/gi; // o app do banco da pessoa, não o nosso
  const achados = [];
  for (const dir of ['specs/features', 'servidor/specs/features'])
    for (const f of fs.readdirSync(path.join(raiz, dir)).filter(f => f.endsWith('.feature'))) {
      let doc = false;
      le(path.join(dir, f)).split('\n').forEach((l, i) => {
        const t = l.trim();
        if (t.startsWith('"""')) return (doc = !doc);
        if (doc || !/^(Dado|Quando|Então|E|Mas|Cenário|Exemplo|Esquema do Cenário|Regra)\b/.test(t)) return;
        const s = t.replace(pode, ''), m = s.match(palavras) || s.match(siglas);
        if (m) achados.push(`${dir}/${f}:${i + 1} "${m[0]}"`);
      });
    }
  regra('cenário não fala de banco, armazenamento, protocolo nem tela por dentro',
    achados.length && `${achados.join('; ')}: reescreva pelo que a pessoa vê, ou mova pra unidade (specs/CLAUDE.md)`);
}

// ---------- todo passo do site é usado por algum cenário ----------
// passo que sobrou de cenário apagado é vocabulário morto: o próximo cenário acha ele, usa, e volta o roteiro velho
{
  const { execFileSync } = require('child_process');
  let saida;
  try {
    saida = execFileSync(path.join(raiz, 'node_modules/.bin/bddgen'), ['export', '-c', 'specs/playwright.config.cjs', '--unused-steps'], { cwd: raiz, encoding: 'utf8' });
  } catch (e) { saida = `erro: ${e.message}`; }
  const n = saida.match(/Unused steps \((\d+)\)/)?.[1];
  const sobras = saida.split('\n').filter(l => /│ .*specs\/passos\//.test(l)).map(l => l.split('│').map(c => c.trim()).filter(Boolean).reverse().join(' '));
  regra('todo passo do site é usado por algum cenário', n === undefined ? `não consegui rodar o bddgen (npm ci?): ${saida.slice(0, 200)}`
    : +n && `${n} sem uso: ${sobras.join('; ')}. apague (ou use)`);
}

if (falhas.length) { console.error('\n' + falhas.join('\n')); process.exit(1); }
