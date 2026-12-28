// a página vem da rede primeiro, com o cache de reserva: atualização chega na hora e o app abre offline com a última versão vista.
// o arquivo com ?v= nunca muda (o ?v= vira o SHA no deploy): com cópia, abre com ela sem perguntar pra rede.
// imagem e fonte sem ?v=: abre com a cópia na hora e a rede atualiza o cache por trás, pra próxima vez.
// a página continua rede primeiro (é ela que traz o ?v= novo), com prazo curto: com sinal ruim, cada arquivo
// esperando o prazo em série (página, css, app.js) fazia o app instalado levar 12 s pra abrir do cache
const CACHE = 'tolisa-v9';
const PRAZO_MS = 3000;
const PRAZO_PAGINA_MS = 1500;
const IMAGEM_FONTE = /\.(woff2?|ttf|otf|png|jpe?g|webp|gif|svg|ico)$/i;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);
// o ?v= vira o SHA a cada deploy: guardada a versão nova de um arquivo, as outras dele saem,
// senão o cache juntava uma cópia do app.js e do style.css por deploy, pra sempre
const guarda = (c, chave, copia) =>
  c.put(chave, copia).then(() => {
    const url = new URL(chave.url);
    if (!url.searchParams.has('v')) return;
    return c
      .keys()
      .then((ks) =>
        Promise.all(
          ks.filter((k) => k.url !== chave.url && new URL(k.url).pathname === url.pathname).map((k) => c.delete(k)),
        ),
      );
  });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const nav = e.request.mode === 'navigate';
  // o HTML sempre revalida: é ele que carrega a versão (?v=) do css e do js.
  // sem isso, o cache de 10 min do Pages segura o HTML velho e o app abre com assets antigos
  const pedido = nav ? new Request(e.request.url, { cache: 'no-cache' }) : e.request;
  // a navegação leva o ?evento= do evento: guarda pela URL sem query, senão cada
  // evento visitado virava uma cópia igual do mesmo index.html no cache
  const chave = nav ? new Request(url.origin + url.pathname) : e.request;
  // o clone tem que sair antes de devolver r: se esperar o caches.open() abrir pra
  // clonar, o navegador já começou a ler o corpo e o clone falha ("body is already used")
  let grava = Promise.resolve();
  const busca = () =>
    fetch(pedido).then((r) => {
      // o /en vira /en/ no Pages, e o navegador recusa como página a resposta que já seguiu um redirecionamento
      if (nav && r.redirected) return Response.redirect(r.url);
      if (r.ok) {
        const copia = r.clone();
        grava = caches.open(CACHE).then((c) => guarda(c, chave, copia));
      }
      return r;
    });
  const reserva = () =>
    caches.match(e.request, { ignoreSearch: true }).then((r) => r || (nav ? caches.match('./index.html') : undefined));
  // o service worker fica vivo até a rede responder e o cache se atualizar, mesmo depois de responder com a cópia
  const segue = (p) =>
    e.waitUntil(
      p
        .then(
          () => grava,
          () => {},
        )
        .catch(() => {}),
    );
  const versao = !nav && url.searchParams.has('v');
  if (versao || (!nav && IMAGEM_FONTE.test(url.pathname))) {
    // ?v= com cópia nem vai pra rede; imagem e fonte vão, por trás. sem cópia, espera a rede;
    // sem rede, qualquer cópia do arquivo serve
    const rede = versao ? null : busca();
    const resposta = caches.match(e.request).then((r) => r || (rede || busca()).catch(() => reserva()));
    segue(rede || resposta);
    return e.respondWith(resposta);
  }
  const rede = busca();
  segue(rede);
  e.respondWith(
    new Promise((ok) => {
      let foi = false;
      const vai = (r) => {
        if (!foi) {
          foi = true;
          clearTimeout(prazo);
          ok(r);
        }
      };
      // estourou o prazo: responde com a cópia se tiver; sem cópia, segue esperando a rede como antes
      const prazo = setTimeout(
        () =>
          reserva().then(
            (r) => r && vai(r),
            () => {},
          ),
        nav ? PRAZO_PAGINA_MS : PRAZO_MS,
      );
      rede.then(vai, () => reserva().then(vai, () => vai(undefined)));
    }),
  );
});

// ---------- aviso no celular (push) ----------
// o push vem vazio (a API não carrega valor nenhum): o aviso se escreve aqui, relendo no banco cada
// evento com aviso ligado. A página guardou (sala, me, code, db) no IndexedDB quando a pessoa ligou.
// O texto é o mesmo do toast do avisaPagos, no app.js
const JANELA_MS = 10 * 60 * 1000; // a mesma da API: pagamento mais velho que isso já não avisa
const PARADO_MS = 7 * 86400 * 1000; // a mesma da API (o PARADO_DIAS do app.js): evento parado há tanto ganha cobrança
// o mêsversário da dívida, a mesma conta da API: 15 dias, depois todo mês no mesmo dia de Brasília, e ainda vale
// por uma semana (o cron não lê toda sala todo dia)
const DIA = 86400000,
  BR = 3 * 3600000,
  NIVER_DIAS = 15,
  NIVER_PRAZO = 7;
const diaBR = (t) => {
  const d = new Date(t - BR);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
/** o último aniversário, até `agora`, da dívida que começou em `at` ({ dia, meses }; meses 0 é o dos 15 dias), ou null */
function ultimoNiver(at, agora) {
  const a = new Date(diaBR(at)),
    hoje = diaBR(agora),
    h = new Date(hoje);
  const marco = (m) =>
    Date.UTC(
      a.getUTCFullYear(),
      a.getUTCMonth() + m,
      Math.min(a.getUTCDate(), new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + m + 1, 0)).getUTCDate()),
    );
  let meses = (h.getUTCFullYear() - a.getUTCFullYear()) * 12 + h.getUTCMonth() - a.getUTCMonth();
  while (meses >= 1 && marco(meses) > hoje) meses--;
  if (meses >= 1) return { dia: marco(meses), meses };
  const quinze = a.getTime() + NIVER_DIAS * DIA;
  return quinze <= hoje ? { dia: quinze, meses: 0 } : null;
}
const avisos = (modo, f) =>
  new Promise((ok, erro) => {
    const pedido = indexedDB.open('tolisa', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('avisos', { keyPath: 'sala' });
    pedido.onerror = () => erro(pedido.error);
    pedido.onsuccess = () => {
      const db = pedido.result,
        t = db.transaction('avisos', modo),
        r = f(t.objectStore('avisos'));
      t.oncomplete = () => {
        db.close();
        ok(r && r.result);
      };
      t.onerror = () => {
        db.close();
        erro(t.error);
      };
    };
  });
const lista = (x) =>
  (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []).filter((v) => v && typeof v === 'object');
// a língua do aparelho, que a página guarda na gaveta ({ sala: 'lingua', lang }). O en.js é das telas; aqui são só estas
// frases, uma do lado da outra
let ingles = false;
const diz = (pt, en) => (ingles ? en : pt);
const reais = (c) => {
  const [i, d] = (Math.abs(c) / 100).toFixed(2).split('.'),
    milhar = (sep) => i.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return diz(`R$ ${milhar('.')},${d}`, `${milhar(',')}.${d}`);
};
const juntos = (ns) => (ns.length > 1 ? ns.slice(0, -1).join(', ') + diz(' e ', ' and ') + ns[ns.length - 1] : ns[0]);
/** o que caiu pra mim num evento desde o último aviso: { texto, code } ou null.
 *  de passagem, refaz a bolinha (contas.n), guarda o mêsversário de uma dívida comigo (contas.niver)
 *  e a cobrança de evento parado (contas.cobra) */
async function novidade(a, contas) {
  if (
    !/^[0-9a-f]{64}$/.test(a.sala) ||
    !/^[a-z0-9]{1,32}$/.test(a.me) ||
    !/^https:\/\/[a-z0-9-]+\.firebaseio\.com$/.test(a.db)
  )
    return null;
  const r = await fetch(`${a.db}/rooms/${a.sala}.json`, { cache: 'no-store' });
  if (!r.ok) return null;
  const sala = await r.json(),
    gente = lista(sala && sala.people),
    agora = Date.now();
  const nome = (id) => String((gente.find((p) => p.id === id) || {}).name || '?').slice(0, 30),
    eu = nome(a.me);
  const evento = sala && typeof sala.name === 'string' && sala.name ? ' · ' + sala.name.slice(0, 40) : '';
  try {
    const st = acerto(sala);
    // a página contou pra quem é "Sou" lá: outra pessoa no aviso deixa a conta como está
    if (contas.eu[a.sala] === a.me) contas.n[a.sala] = st.filter((t) => t.from === a.me || t.to === a.me).length;
    // a diva cobra sozinha: a API manda push pra quem tem a receber em evento parado. se nenhum pagamento
    // novo explicar o push, o aviso é a cobrança do primeiro evento parado em que me devem
    const meus = st.filter((t) => t.to === a.me),
      quem = meus.map((t) => nome(t.from)),
      devem = meus.reduce((s, t) => s + t.c, 0);
    if (!contas.cobra && meus.length && agora - (+sala.updatedAt || agora) >= PARADO_MS)
      contas.cobra = {
        code: a.code,
        tag: 'cobra:' + a.code,
        texto: diz(
          `🧾 ${juntos(quem)} te deve${quem.length > 1 ? 'm' : ''} ${reais(devem)}${evento}. bora cobrar?`,
          `🧾 ${juntos(quem)} owe${quem.length > 1 ? '' : 's'} you ${reais(devem)}${evento}. time to ask?`,
        ),
      };
    // a API manda push no mêsversário de uma dívida comigo: a dívida conta do último gasto em que o devedor entrou
    // (o aniversario() do app.js). O toque abre a cobrança dele; o que já avisou não avisa de novo (a.nivers)
    const fora = new Set(Array.isArray(sala.deleted) ? sala.deleted : []),
      hoje = diaBR(agora),
      gastos = lista(sala.expenses).filter((e) => e.kind !== 'payment' && !fora.has(e.id) && typeof e.at === 'number'),
      ja = Array.isArray(a.nivers) ? a.nivers : [];
    for (const t of contas.niver ? [] : meus) {
      const at = Math.max(0, ...gastos.filter((e) => membros(e).includes(t.from)).map((e) => e.at)),
        n = at && ultimoNiver(at, agora);
      if (!n || hoje - n.dia >= NIVER_PRAZO * DIA || ja.includes(`${t.from}:${n.dia}`)) continue;
      const idade = n.meses
          ? `${n.meses} ${n.meses > 1 ? diz('meses', 'months') : diz('mês', 'month')}`
          : `${NIVER_DIAS} ${diz('dias', 'days')}`,
        ehHoje = n.dia === hoje;
      contas.niver = {
        a,
        chave: `${t.from}:${n.dia}`,
        code: a.code,
        cobra: t.from,
        tag: `niver:${a.code}:${t.from}`,
        texto: diz(
          `🎂 ${ehHoje ? 'hoje ' : ''}a dívida de ${nome(t.from)} ${ehHoje ? 'faz' : 'fez'} ${idade}: ${reais(t.c)}${evento}. toca pra cobrar 💅`,
          `🎂 ${nome(t.from)}'s debt ${ehHoje ? 'is' : 'turned'} ${idade} old${ehHoje ? ' today' : ''}: ${reais(t.c)}${evento}. tap to ask 💅`,
        ),
      };
      break;
    }
  } catch {}
  const vistos = new Set(Array.isArray(a.vistos) ? a.vistos : []);
  // o que é novo e não fui eu que fiz: pagamento marcado ou gasto anotado (byId é o id de quem anotou; aparelho antigo só tem o nome)
  const novos = lista(sala && sala.expenses).filter(
    (e) =>
      (e.kind === 'payment' || e.kind === undefined) &&
      typeof e.id === 'string' &&
      !vistos.has(e.id) &&
      typeof e.at === 'number' &&
      agora - e.at < JANELA_MS &&
      e.by !== eu &&
      e.byId !== a.me &&
      typeof e.amount === 'number',
  );
  if (!novos.length) return null;
  await avisos('readwrite', (s) => s.put({ ...a, vistos: [...vistos, ...novos.map((e) => e.id)].slice(-50) }));
  const recebe = (e) => (Array.isArray(e.among) ? e.among : Object.values(e.among || {}))[0];
  const soma = (es) => reais(es.reduce((s, e) => s + Math.round(e.amount * 100), 0));
  const pra = novos.filter((e) => e.kind === 'payment' && !e.forgiven && recebe(e) === a.me && e.payer !== a.me);
  if (pra.length) {
    const quem = [...new Set(pra.map((e) => nome(e.payer)))];
    return {
      code: a.code,
      texto: `💸 ${juntos(quem)} ${diz(quem.length > 1 ? 'te pagaram' : 'te pagou', 'paid you')} ${soma(pra)}${evento}`,
    };
  }
  // o perdão avisa quem devia
  const perdoes = novos.filter((e) => e.kind === 'payment' && e.forgiven === true && e.payer === a.me);
  if (perdoes.length) {
    const quem = [...new Set(perdoes.map((e) => nome(recebe(e))))];
    return {
      code: a.code,
      texto: `🙏 ${juntos(quem)} ${diz(quem.length > 1 ? 'perdoaram teus' : 'perdoou teus', 'forgave your')} ${soma(perdoes)}${evento}`,
    };
  }
  // o gasto novo avisa quem divide (com a parte dele) e quem pagou
  const fora = new Set(Array.isArray(sala.deleted) ? sala.deleted : []),
    ids = new Set(gente.map((p) => p.id));
  const gastos = novos.filter(
    (e) => e.kind === undefined && !fora.has(e.id) && (membros(e).includes(a.me) || e.payer === a.me),
  );
  if (gastos.length) {
    const quem = [...new Set(gastos.map((e) => String(e.by || diz('alguém', 'someone')).slice(0, 30)))],
      anotou = diz(quem.length > 1 ? 'anotaram' : 'anotou', 'added');
    if (gastos.length > 1)
      return {
        code: a.code,
        texto: `🧾 ${juntos(quem)} ${anotou} ${gastos.length} ${diz('gastos com você', 'expenses with you')}${evento}`,
      };
    const e = gastos[0],
      oque = e.desc ? String(e.desc).slice(0, 40) : diz('um gasto', 'an expense');
    if (e.payer === a.me)
      return {
        code: a.code,
        texto: `🧾 ${quem[0]} ${anotou} ${oque} (${soma([e])}), ${diz('que você pagou', 'paid by you')}${evento}`,
      };
    const minha = reais(parte(e, a.me, ids));
    return {
      code: a.code,
      texto: `🧾 ${quem[0]} ${anotou} ${oque}: ${diz('tua parte é', 'your share is')} ${minha}${evento}`,
    };
  }
  return null;
}
/** a parte de `id` num gasto, em centavos: a mesma conta do app.js (as partes valem se fecham o valor; senão divide
 *  igual, e o centavo que sobra vai pros primeiros) */
function parte(e, id, ids) {
  const among = membros(e),
    quem = among.filter((x) => ids.has(x)),
    c = Math.round(+e.amount * 100),
    i = quem.indexOf(id);
  if (i < 0 || !Number.isFinite(c)) return 0;
  return partesDe(e, among, quem, c)[i];
}
/** quanto cada um de `ids` paga num gasto, a mesma conta do shareOf() do app.js: as partes gravadas valem se fecham o
 *  valor (o gasto novo dividido igual grava as partes com o centavo em quem pagou); senão divide igual, e o centavo que
 *  sobra vai pros primeiros */
function partesDe(e, among, ids, c) {
  const partes =
    e.shares && typeof e.shares === 'object' ? among.map((x) => Math.max(0, Math.round(+e.shares[x] || 0))) : null;
  const certas = partes && partes.reduce((s, x) => s + x, 0) === c;
  const n = ids.length,
    base = Math.floor(c / n);
  if (certas) return ids.map((id) => partes[among.indexOf(id)]);
  return ids.map((_, i) => base + (i < c - base * n ? 1 : 0));
}
/** até 2 centavos ninguém cobra: a mesma conta do semMigalha() do app.js */
function semMigalha(b) {
  for (const [k, v] of b) if (Math.abs(v) <= 2) b.set(k, 0);
  let sobra = 0;
  for (const v of b.values()) sobra += v;
  const maior = [...b.keys()]
    .filter((k) => Math.sign(b.get(k)) === Math.sign(sobra))
    .sort((x, y) => Math.abs(b.get(y)) - Math.abs(b.get(x)))[0];
  if (sobra && maior) b.set(maior, b.get(maior) - sobra);
  return b;
}
// a bolinha no ícone: a página guarda quantas linhas do acerto são minhas em cada evento ({ sala: 'bolinha', n });
// o push refaz a conta do evento que ele releu e soma tudo de novo. Só o número, nunca valor
// mexeu na conta do app.js (clean, balances, settlements), mexa aqui também
const okId = (id) => typeof id === 'string' && /^[a-z0-9]{1,32}$/.test(id);
const membros = (e) => (Array.isArray(e.among) ? e.among : Object.values(e.among || {}));
/** o saldo de cada um em centavos, a mesma conta do balances() do app.js; `gastos` são os itens que entram na soma */
function saldos(sala, gastos) {
  const b = new Map(
    lista(sala && sala.people)
      .filter((p) => okId(p.id))
      .map((p) => [p.id, 0]),
  );
  const fora = new Set(Array.isArray(sala && sala.deleted) ? sala.deleted : []);
  for (const e of gastos) {
    const among = membros(e),
      ids = among.filter((id) => b.has(id)),
      c = Math.round(+e.amount * 100);
    if (fora.has(e.id) || !Number.isFinite(c) || !ids.length || !b.has(e.payer)) continue;
    b.set(e.payer, b.get(e.payer) + c);
    const p = partesDe(e, among, ids, c);
    ids.forEach((id, i) => b.set(id, b.get(id) - p[i]));
  }
  return semMigalha(b);
}
/** a mesma conta do app.js (balances + settlements): quem paga quanto (c, em centavos) pra quem. A fila é a do saldo sem
 *  os pagamentos: pagar uma parte não muda as duplas */
function acerto(sala) {
  const itens = lista(sala && sala.expenses),
    fila = saldos(
      sala,
      itens.filter((e) => e.kind !== 'payment'),
    ),
    vez = (x, y) => Math.abs(fila.get(y.id) || 0) - Math.abs(fila.get(x.id) || 0);
  const d = [],
    cr = [];
  for (const [id, v] of saldos(sala, itens))
    if (v < 0) d.push({ id, c: -v });
    else if (v > 0) cr.push({ id, c: v });
  d.sort(vez);
  cr.sort(vez);
  const st = [];
  let i = 0,
    j = 0;
  while (i < d.length && j < cr.length) {
    const v = Math.min(d[i].c, cr[j].c);
    st.push({ from: d[i].id, to: cr[j].id, c: v });
    d[i].c -= v;
    cr[j].c -= v;
    if (!d[i].c) i++;
    if (!cr[j].c) j++;
  }
  return st;
}
self.addEventListener('push', (e) =>
  e.waitUntil(
    (async () => {
      let aviso = null;
      try {
        const todos = await avisos('readonly', (s) => s.getAll()),
          bol = todos.find((a) => a.sala === 'bolinha'),
          contas = { eu: { ...(bol && bol.eu) }, n: {} };
        ingles = todos.some((a) => a.sala === 'lingua' && a.lang === 'en');
        for (const a of todos) if ((aviso = await novidade(a, contas).catch(() => null))) break;
        aviso = aviso || contas.niver || contas.cobra || null;
        // o mêsversário avisado fica anotado no evento: o próximo push conta o da próxima dívida
        if (aviso && aviso === contas.niver) {
          const { a, chave } = aviso;
          await avisos('readwrite', (s) => {
            const g = s.get(a.sala);
            g.onsuccess = () => {
              if (g.result) s.put({ ...g.result, nivers: [...(g.result.nivers || []), chave].slice(-30) });
            };
            return g;
          });
        }
        if (bol && 'setAppBadge' in self.navigator) {
          // relê e grava na mesma transação: a página pode ter regravado a bolinha enquanto o banco respondia
          // só os eventos que a página ainda conta: o esquecido lá não volta pela porta do push
          let n = {};
          await avisos('readwrite', (s) => {
            const g = s.get('bolinha');
            g.onsuccess = () => {
              if (!g.result) return;
              n = { ...g.result.n };
              for (const k in contas.n) if (k in n) n[k] = contas.n[k];
              s.put({ ...g.result, n });
            };
            return g;
          });
          const total = Object.values(n).reduce((s, x) => s + (+x || 0), 0);
          await (total ? self.navigator.setAppBadge(total) : self.navigator.clearAppBadge());
        }
      } catch {}
      // o navegador exige uma notificação por push: sem achar o pagamento nem a cobrança, vai a genérica, que não afirma
      // nada (push de inscrição velha, de evento que o aparelho já esqueceu, também cai aqui)
      let {
        texto = diz('tem novidade no tô lisa', "there's news on flat broke"),
        code = '',
        tag = 'pago:' + code,
        cobra = '',
      } = aviso || {};
      // o botão de testar do admin guardou a hora do toque ({ sala: 'teste', em }): o aviso diz quanto demorou e conta pra página
      const teste = await avisos('readonly', (s) => s.get('teste')).catch(() => null);
      if (teste && typeof teste.em === 'number' && Date.now() - teste.em < 10 * 60 * 1000) {
        const ms = Date.now() - teste.em;
        await avisos('readwrite', (s) => s.delete('teste')).catch(() => {});
        texto += `\n(teste: chegou em ${(ms / 1000).toFixed(1).replace('.', ',')} s)`;
        tag = 'teste';
        for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
          c.postMessage({ teste: ms, texto });
      }
      await self.registration.showNotification(diz('tô lisa', 'flat broke'), {
        body: texto,
        icon: 'ficha-192.png',
        tag,
        data: { code, cobra },
      });
    })(),
  ),
);
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { code = '', cobra = '' } = e.notification.data || {};
  // o mêsversário abre já na cobrança de quem deve (&cobra=)
  const url = new URL(
    code ? '?evento=' + encodeURIComponent(code) + (cobra ? '&cobra=' + encodeURIComponent(cobra) : '') : './',
    self.registration.scope,
  ).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      const aberta = cs.find((c) => c.url === url);
      return aberta ? aberta.focus() : self.clients.openWindow(url);
    }),
  );
});
