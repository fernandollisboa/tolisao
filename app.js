// @ts-check
/** @typedef {{ id: string, name: string, at: number }} Person */
/** @typedef {{ id: string, desc: string, amount: number, payer: string, among: string[], at: number, kind?: 'payment', forgiven?: true, by?: string, byId?: string, shares?: Record<string, number> }} Expense */
/** @typedef {{ id: string, desc: string, amount: number, at: number, by: string, byId?: string, goneAt: number, to?: string, lostTo?: string }} Gone */
/** @typedef {{ v: 2, name: string, updatedAt: number, people: Person[], expenses: Expense[], deleted: string[], gone: Gone[] }} Room */
/** @typedef {{ from: string, to: string, cents: number }} Transfer */
/** @typedef {Record<string, { owed: number, seen: string[] }>} Unsent */
(() => {
  // o app inteiro mora neste arquivo. As seções, na ordem (cada uma abre com um
  // "// ---------- nome ----------" e mora num "// #region nome", que o editor dobra):
  //   língua → config → o que fica no aparelho (localStorage) → o estado da página
  //   → a conta: limpar e mesclar (clean, merge) → o banco (sync) → dinheiro
  //   → a conta: saldos e quem paga quem (balances, settlements) → cores
  //   → fila das animações → desenhos (ícones) → pix → aviso no celular → a nota (render) → o anotar
  //   → cartões (overlays) → entrar num evento → meus eventos → o código pessoal → a digital → botões → cliques
  //   → imagem da comanda → instalar → a ficha do rodapé → código de barras → início
  // o QR (qrMatriz, qrSvg) mora no qr.js, que o index.html carrega antes: a plaquinha de mesa (mesa/) usa o mesmo.
  // tudo começa na última seção, "início": lê o ?evento= do endereço e abre o evento.

  // #region língua
  // ---------- língua ----------
  // o app é em português; o inglês (lá ele se chama flat broke) mora no en.js, que só quem escolheu inglês baixa. A
  // escolha é do aparelho: o ?lang=en liga e o ?lang=pt volta. No link de um evento, e no app instalado (que abre sempre
  // com ele), só vale pra quem nunca escolheu: o link da amiga não troca a língua de quem já tem a sua
  /** as frases em inglês, pela frase em português; null é o português @type {Record<string, any> | null} */
  const EN = (() => {
    let d = {};
    try {
      d = JSON.parse(localStorage.getItem('tolisa') || '{}') || {};
    } catch {}
    const q = new URLSearchParams(location.search),
      pede = q.get('lang'),
      fica = d.lang && (q.has('evento') || matchMedia('(display-mode: standalone)').matches);
    if ((pede === 'en' || pede === 'pt') && d.lang !== pede && !fica) {
      d.lang = pede;
      try {
        localStorage.setItem('tolisa', JSON.stringify(d));
      } catch {}
    }
    return d.lang === 'en' ? /** @type {any} */ (window).TEXTOS_EN || {} : null;
  })();
  // em inglês sem as frases ainda: busca o en.js, com o mesmo ?v= daqui, e roda este arquivo de novo. Não veio (sem
  // rede), segue em português
  if (EN && !('TEXTOS_EN' in window)) {
    const versao = new URL(/** @type {HTMLScriptElement} */ (document.currentScript).src).search;
    const poe = (/** @type {string} */ arquivo, /** @type {() => void} */ depois) => {
      const s = document.createElement('script');
      s.src = arquivo + versao;
      s.onload = depois;
      s.onerror = () => {
        /** @type {any} */ (window).TEXTOS_EN = {};
        depois();
      };
      document.head.append(s);
    };
    poe('en.js', () => poe('app.js', () => {}));
    return;
  }
  /** a frase na língua do aparelho. Escreve em português, solta entre aspas ou, com valores no meio, em crase com o diz
   *  na frente: no en.js a chave é a mesma frase com {} no lugar de cada valor, e o inglês é outra frase com os {} na
   *  mesma ordem, ou uma função dos valores (plural, ordem trocada). Frase sem inglês sai em português.
   *  Não escapa nada: o que vem do banco passa por esc() antes, como em qualquer html daqui
   *  @param {string | readonly string[]} frase @param {...any} valores @returns {string} */
  const diz = (frase, ...valores) => {
    const partes = typeof frase === 'string' ? [frase] : frase,
      en = EN && EN[partes.join('{}')];
    if (typeof en === 'function') return en(...valores);
    return (typeof en === 'string' ? en.split('{}') : partes).reduce((t, p, i) => t + valores[i - 1] + p);
  };
  // o que já vem escrito no index.html
  if (EN) {
    document.documentElement.lang = 'en';
    document.querySelector('#privLink')?.setAttribute('href', 'en/privacy/');
    // quem instala em inglês ganha o ícone com o nome de lá
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', 'manifest-en.json');
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', diz('tô lisa'));
    const textos = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    while (textos.nextNode()) {
      const no = /** @type {Text} */ (textos.currentNode),
        frase = no.data.trim();
      if (frase in EN) no.data = no.data.replace(frase, () => diz(frase));
    }
    for (const attr of ['title', 'aria-label', 'placeholder'])
      for (const el of document.querySelectorAll(`[${attr}]`)) {
        const frase = el.getAttribute(attr) || '';
        if (frase in EN) el.setAttribute(attr, diz(frase));
      }
  }
  /** datas e horas: em inglês, do jeito do aparelho (3/25 ou 25/03) se ele também for em inglês */
  const LOCALE = !EN ? 'pt-BR' : /^en\b/.test(navigator.language) ? navigator.language : 'en-GB';
  // #endregion
  // #region config
  // ---------- config ----------
  const DB = 'https://racha-77bc7-default-rtdb.firebaseio.com';
  const API = 'https://tolisa-api.fernando-costa-fd0.workers.dev'; // o worker do aviso no celular (servidor/)
  const POLL_MS = 6000;
  const REDE_MS = 8000; // prazo de cada ida ao banco: rede engasgada no bar vira "Offline" em vez de prender o sync
  const SEM_REDE = diz('a rede não respondeu'); // o rodapé diz isso e não o erro cru (HTTP 401, "Failed to fetch"…)
  const APERTO_VISITAS = 3; // o aperto dos itens só nas primeiras visitas, e nunca depois de abrir a lista
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // rodando na máquina: não conta visita
  const JA_ANOTADO_H = 12; // gasto com o mesmo valor e o mesmo pagante, anotado há menos que isso: o anotar pergunta se não é o mesmo
  const TODOS_DESDE = 5; // com tanta gente no evento, o anotar ganha o "desmarcar todos"; com menos, tirar um por um é igual
  const MIGALHA = 2; // em centavos: saldo até aqui ninguém cobra, vira quite (o balances() e o sw.js e o servidor)
  const PERDOA_ATE = 5000; // em centavos: dívida abaixo disso, com 1 dia ou mais, se perdoa no cartão do recebi
  // o dono do aparelho é o nome que mais fui nos eventos daqui. Com 1 evento o aparelho pergunta se sou ele; a partir
  // de DONO_CERTO já entra como ele, e a partir de PIX_DIRETO a chave pix dele entra sozinha (antes, num toque)
  const DONO_CERTO = 2;
  const PIX_DIRETO = 3;
  const PARADO_DIAS = 7; // evento sem mudança há tantos dias, e me devem: ganha selo na lista e o zap cobra com outro tom
  // com a lista cheia (QUITADO_LISTA eventos ou mais no aparelho), o evento quite e sem mudança há QUITADO_HORAS desce
  // pros "quitados antigos", recolhidos no fim. Com poucos eventos, nada se recolhe: o quitado antigo fica à vista pra sempre
  const QUITADO_LISTA = 3;
  const QUITADO_HORAS = 24;
  const ESQUECIDO_DIAS = 30; // daí em diante a cobrança é da diva
  const MAX_NO_CODIGO = 40; // eventos que o código pessoal mostra, os últimos mexidos: o MAX_EVENTOS do servidor/src/leitura.js
  const RENOVA_CODIGO_DIAS = 30; // sem mudar nada, a lista vai de novo uma vez por mês: parada 6 meses, o servidor apaga
  // guardar e entrar com a digital (passkey, #168), protótipo: desligado pra todo mundo. O dono liga só no
  // aparelho dele abrindo o site com ?digital (fica lembrado; ?digital=0 desliga)
  const DIGITAL = false;
  // a galera de sempre: no Quem vai?, quem já rachou comigo em outros eventos vem num toque, a mesma pessoa
  // (o mesmo id). Desligada pra todo mundo. Liga no aparelho com ?galera (fica lembrado; ?galera=0 desliga)
  const GALERA = false;
  // o modo mesa, a conta do restaurante: por enquanto é a foto da conta no canto do título do anotar, de referência pra
  // digitar os itens. Desligado pra todo mundo. Liga no aparelho com ?mesa
  // (fica lembrado; ?mesa=0 desliga). O que vier pra mesa (dividir sem ninguém ter pago) entra atrás desta mesma flag
  const MESA = false;
  // os temas (#285): quem nunca escolheu fica no papel (TEMA vazio). O "tema: papel" do pé da nota troca a cada toque,
  // na ordem de TEMAS, e fica lembrado no aparelho; o celular segue o claro/escuro dele (escuro vira o neon). Com tema,
  // o html ganha data-tema (e data-escuro nos escuros) e o style.css redefine as cores. Tema novo: entra aqui, no BARRA
  // e no style.css; se for escuro, no ESCUROS também. O natal é claro: o papel de sempre com pisca-pisca e a diva de gorro,
  // e é o padrão de 1º de novembro até o dia de Reis (NATAL, a virada do dia no relógio do aparelho). Quem toca no papel
  // fica nele
  // o <script> do <head> do index.html faz a mesma conta antes da primeira pintura: mudou o NATAL, o ESCUROS ou o BARRA, mude lá
  const NATAL = [new Date(2026, 10, 1), new Date(2027, 0, 7)];
  const TEMA = !EN && Date.now() >= NATAL[0].getTime() && Date.now() < NATAL[1].getTime() ? 'natal' : '';
  const TEMAS = [
    ['', 'papel'],
    ['natal', 'natal'],
    ['neon', 'neon'],
    ['grafite', 'grafite'],
    ['auto', 'celular'],
  ].filter(([id]) => !EN || id !== 'natal'); // o natal é todo em português: as falas, o gorro no Ô do título
  const CURRENCY = EN ? '' : 'R$'; // em inglês o valor vai sem moeda: serve pra qualquer país, e o banco não guarda qual é

  /** @returns {any} */
  const $ = (s) => document.querySelector(s);
  /** @returns {HTMLInputElement[]} */
  const inputs = (s) => /** @type {HTMLInputElement[]} */ ([...document.querySelectorAll(s)]);
  /** n letras de [a-z0-9] tiradas do crypto: o que protege (tok do pix, final do código) não pode vir do Math.random */
  const sorteia = (n) =>
    [...crypto.getRandomValues(new Uint8Array(n))].map((b) => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');
  const uid = () => sorteia(8);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const sha = async (s) =>
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const semCartao = () => document.querySelector('#overlay').classList.contains('hidden');
  /** o cartão de quem é você está aberto (o fechado guarda o html, com o #whoSel dentro) */
  const quemAberto = () => !semCartao() && !!document.querySelector('#whoSel');
  // #endregion
  // #region o que fica no aparelho (localStorage)
  // ---------- o que fica no aparelho (localStorage) ----------
  /** localStorage que não quebra: em aba anônima ou com o armazenamento cheio ele lança erro */
  const ls = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
        return true;
      } catch {
        return false;
      }
    },
    del: (k) => {
      try {
        localStorage.removeItem(k);
      } catch {}
    },
  };
  // o que fica no aparelho, em duas gavetas de JSON:
  //   tolisa         { visits, countedDay, installPrompted, itemsOpened, myName, pixKey, pixName, passkeyOn, passkeyId, pixDigital, avisoSim, galeraOn, mesaOn, testesOn, tema, readCode }
  //                  (myName: o último nome que escolhi; pixKey: a minha última chave pix, nunca o tok; pixName: de quem é ela;
  //                  passkeyOn: a digital ligada neste aparelho pelo ?digital; passkeyId: a passkey que guardou a lista; pixDigital: o id da passkey do pix, ou false se a digital daqui não tem PRF;
  //                  avisoSim: já disse sim ao 🔔 uma vez, os outros eventos ligam sozinhos;
  //                  galeraOn: a galera de sempre no Quem vai?, pelo ?galera; mesaOn: o modo mesa (a foto da conta), pelo ?mesa;
  //                  testesOn: tudo que está em teste de uma vez, pelo ?testes;
  //                  tema: o tema escolhido no pé da nota ('papel' é o papel; sem ele, vale o TEMA);
  //                  readCode: o código pessoal de Meus eventos, { code, tok, sent, at }: o tok, que troca a lista e cancela, nunca aparece;
  //                  sent é a última lista que o servidor recebeu, e at, quando)
  //   tolisa:<sala>  { code, openedAt, changedAt, hidden, me, lastSeen, pixTokens: {pessoa: tok}, lightsSeen: [pessoa], paysSeen: [id], unsentPays: {pagamento: {owed, seen}}, snapshot,
  //                  pushTok, pushOn, pushTry, charged, naoSou }  (naoSou: a pessoa que eu disse que não sou, pra não perguntar de novo; pushTok: o segredo dos avisos desse evento, como o tok do pix; pushOn: quem ligou o aviso;
  //                  pushTry: pra quem o aviso já tentou ligar sozinho, pra não insistir a cada render;
  //                  charged: {pessoa: quantas vezes cobrei no zap}, pra cada cobrança lembrar de um jeito)
  // quem lê sempre pega o que está no localStorage na hora, então outra aba não perde o que gravou
  const DEVICE = 'tolisa',
    roomKey = (id) => `${DEVICE}:${id}`;
  /** lê uma gaveta (um JSON no localStorage); estragada ou vazia, vem {} @returns {Record<string, any>} */
  const gaveta = (k) => {
    try {
      const o = JSON.parse(ls.get(k) || '{}');
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch {
      return {};
    }
  };
  /** abre a gaveta, deixa `f` mexer nela e grava de volta @param {string} k @param {(o: Record<string, any>) => void} f */
  const mexe = (k, f) => {
    const o = gaveta(k);
    f(o);
    return ls.set(k, JSON.stringify(o));
  };
  const device = () => gaveta(DEVICE),
    setDevice = (campo, v) =>
      mexe(DEVICE, (o) => {
        if (v === undefined) delete o[campo];
        else o[campo] = v;
      });
  // as chaves antigas (racha:visitas, racha:<sala>:pixtok:<pessoa>…) mudam pras gavetas uma vez.
  // O tok do pix não pode se perder: sem ele a pessoa nunca mais troca a chave, então
  // o velho só sai depois que o novo gravou
  const migraChavesVelhas = () => {
    let velhas = [];
    try {
      velhas = Object.keys(localStorage).filter((k) => k.startsWith('racha:'));
    } catch {}
    if (!velhas.length) return;
    const dev = gaveta(DEVICE),
      salas = {},
      sala = (id) => (salas[id] ||= gaveta(roomKey(id)));
    for (const k of velhas) {
      const v = ls.get(k) || '',
        [, a, b, c] = k.split(':'),
        json = () => {
          try {
            return JSON.parse(v);
          } catch {
            return undefined;
          }
        };
      if (a === 'visitas') dev.visits = Math.max(+v || 0, dev.visits || 0);
      else if (a === 'convidou') dev.installPrompted = true;
      else if (a === 'abriuItens') dev.itemsOpened = true;
      else if (a === 'room') dev.lastRoom ??= json();
      else if (/^[0-9a-f]{64}$/.test(a)) {
        if (!b) sala(a).snapshot ??= json();
        else if (b === 'me') sala(a).me ??= v;
        else if (b === 'seen') sala(a).lastSeen ??= +v || 0;
        else if (b === 'pixtok' && c) (sala(a).pixTokens ||= {})[c] ??= v;
      }
    }
    const ok = [[DEVICE, dev], ...Object.entries(salas).map(([id, o]) => [roomKey(id), o])].every(([k, o]) =>
      ls.set(k, JSON.stringify(o)),
    );
    if (ok) velhas.forEach(ls.del);
  };
  migraChavesVelhas();
  // o último evento aberto morava na gaveta do aparelho; agora cada evento guarda o próprio
  // código, que é o que a lista de eventos precisa pra reabrir. Sem ele o evento não volta
  const migraUltimoEvento = () => {
    const r = device().lastRoom;
    if (!r) return;
    if (
      typeof r.code === 'string' &&
      /^[0-9a-f]{64}$/.test(r.id || '') &&
      !mexe(roomKey(r.id), (o) => {
        o.code ??= r.code;
        o.openedAt ??= Date.now();
      })
    )
      return;
    setDevice('lastRoom', undefined);
  };
  migraUltimoEvento();
  // visitas contadas neste aparelho: o convite de instalar e o aperto dos itens leem daqui
  const visitas = (+device().visits || 0) + 1;
  setDevice('visits', visitas);
  // aparelhos por dia: um +1 no banco, que ninguém lê (só o dono, no console). O dia é o de Brasília (2026-10-06)
  const hojeBR = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  // ?testes liga de uma vez tudo que está em teste (o modo mesa, a galera de sempre e a digital) e fica lembrado;
  // ?testes=0 desliga. O link de cada um continua valendo sozinho
  {
    const q = new URLSearchParams(location.search);
    if (q.has('testes')) setDevice('testesOn', q.get('testes') === '0' ? undefined : true);
  }
  const emTeste = () => device().testesOn === true;
  // o dono: aparelho em que o último nome que escolhi foi Fernando ganha o admin e fica fora das visitas, sem flag (a chave
  // do painel é que protege). Roda já no começo, antes do buscaNome existir: por isso tira o acento aqui mesmo
  const souFernando = () =>
    typeof device().myName === 'string' &&
    device()
      .myName.toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim() === 'fernando';
  // soma 1 em visitas/<dia> no banco, uma vez por aparelho por dia; o dono lê no admin. O Fernando não conta
  if (!LOCAL && DB && !souFernando() && device().countedDay !== hojeBR)
    fetch(`${DB}/visitas/${hojeBR}.json?print=silent`, {
      method: 'PUT',
      body: '{".sv":{"increment":1}}',
      keepalive: true,
    })
      .then((r) => r.ok && setDevice('countedDay', hojeBR))
      .catch(() => {});
  // #endregion
  // #region o estado da página
  // ---------- o estado da página ----------
  // tudo que muda enquanto a página está aberta. O resto do arquivo lê e escreve aqui
  /** o id do evento no banco: sha-256 do código @type {string|null} */ let groupId = null;
  /** o código do evento: sorteado ("k7f3q9"), ou o nome com final sorteado dos eventos de antes ("churras-k7f3q9") */ let roomName =
    '';
  /** o evento: gente, gastos e pagamentos @type {Room|null} */ let state = null;
  /** o id da pessoa que está vendo ("Sou Fulano") @type {string|null} */ let me = null;
  /** o &quem= do link compartilhado: quem abre já entra como essa pessoa @type {string|null} */ let quemDoLink = null;
  /** o &cobra= do aviso de mêsversário da dívida: abre já cobrando essa pessoa @type {string|null} */ let cobraDoAviso =
    null;
  /** quando esta pessoa viu o evento pela última vez: o que chegou depois ganha "novo" */ let lastSeen = 0;
  /** pessoa → chave pix, lida do banco @type {Record<string, string>} */ let pixKeys = {};
  /** já consultou as chaves pix uma vez (antes disso, nada de botão de pix) */ let pixReady = false;
  /** o "usar minha chave pix" está gravando: o segundo toque sortearia outro tok e travava a chave */ let pondoPix = false;
  /** a lista de itens aberta, e com todos (não só os 10 últimos) */ let itemsOpen = false,
    showAll = false;
  /** os itens apagados, recolhidos no fim da lista, estão abertos */ let showGone = false;
  /** os itens com os detalhes abertos @type {Set<string>} */ const openItems = new Set();
  /** o anotar: 'equal' (igual) ou 'custom' (partes diferentes) */ let splitMode = 'equal';
  /** o gasto que o anotar está editando @type {string|null} */ let editando = null;
  /** a conta tinha dívida no render de antes: zerar agora é o que chama a nevasca do natal */ let tinhaDivida = false;
  const NEVASCA_MS = 6000, // a nevasca do natal (o nevascaSome do style.css)
    GORRO_MS = 1300; // a pirueta do gorro do título (o voaGorro do style.css)
  let pollTimer = null,
    saving = false, // um sync de cada vez
    deNovo = false; // pediram sync no meio de outro: roda de novo no fim, senão o gasto anotado ali espera o próximo poll
  /** os pagamentos marcados aqui que o banco ainda não tem, cópia do unsentPays da gaveta: quanto a dupla devia na hora
   *  do toque, em centavos, e os pagamentos dela que a nota já tinha (semDobro) @type {Unsent} */
  let porSubir = {};
  /** termina com o sync em curso: quem precisa do banco de agora espera ele (syncFresco) */
  let emCurso = Promise.resolve();
  /** a sala (o canon) que o último sync desenhou e gravou no cache: o poll sem novidade não refaz a nota (#435).
   *  Vazio pede o próximo sync desenhar de novo (o cartão fechou, e o que esperava ele entra) */
  let desenhado = '';
  // a ficha do rodapé; as duas funções são preenchidas em jogaDiva(), lá no fim
  const ficha = {
    /** a ficha vai cair: o Sou Fulano e o ✎ esperam ela pegar a vez na fila */
    vem: () => false,
    /** joga a ficha de novo (trocou de pessoa, ela entrou num botão, a diva voltou a falar) */
    rejoga: () => {},
  };
  /** o nome que aparece: o que a pessoa digitou quando criou (evento antigo: o próprio código) */
  const evento = () => (state && state.name) || roomName;

  /** @returns {Room} */
  const fresh = (name = '') => ({ v: 2, name, updatedAt: Date.now(), people: [], expenses: [], deleted: [], gone: [] });
  const room = () => gaveta(roomKey(groupId)),
    setRoom = (campo, v) =>
      mexe(roomKey(groupId), (o) => {
        o[campo] = v;
      });
  const cacheSave = () => setRoom('snapshot', state);
  const cacheLoad = () => {
    try {
      return clean(room().snapshot);
    } catch {
      return null;
    }
  };

  // #endregion
  // #region a conta: limpar e mesclar (clean, merge)
  // ---------- a conta: limpar e mesclar (união por id; exclusões vencem) ----------
  // dados do banco/cache são de terceiros: só ids [a-z0-9] entram em atributos HTML, tudo o mais vira string curta ou número
  const okId = (id) => typeof id === 'string' && /^[a-z0-9]{1,32}$/.test(id);
  // o limite é em unidade UTF-16 porque é o que o .validate do banco conta (length <= 40,
  // 30, 60): cortar por grafema deixaria 40 emojis com 80 unidades e a escrita seria
  // recusada. Só não pode parar no meio de um par surrogate — meia letra vira � na tela,
  // na comanda e no zap. Aparar a metade órfã nunca deixa a string maior que o orçamento.
  const apara = (t) => (/[\uD800-\uDBFF]$/.test(t) ? t.slice(0, -1) : t);
  const str = (v, n) => (typeof v === 'string' ? apara(v.slice(0, n)) : '');
  // um gasto se divide entre até 100 pessoas: o banco valida o among com índice de até 2 dígitos.
  // Acima disso o gasto inteiro fica de fora, porque cortar gente deixaria a conta sem fechar
  const RACHA_MAX = 100;
  /** @param {any} d @returns {Room|null} */
  function clean(d) {
    if (!d || typeof d !== 'object') return null;
    const people = (Array.isArray(d.people) ? d.people : [])
      .filter((p) => p && okId(p.id) && str(p.name, 30).trim())
      .map((p) => ({ id: p.id, name: str(p.name, 30), at: +p.at || 0 }));
    const expenses = (Array.isArray(d.expenses) ? d.expenses : [])
      .filter(
        (e) =>
          e &&
          okId(e.id) &&
          okId(e.payer) &&
          Array.isArray(e.among) &&
          e.among.length &&
          e.among.length <= RACHA_MAX &&
          e.among.every(okId) &&
          Number.isFinite(+e.amount),
      )
      .map((e) => {
        const o = {
          id: e.id,
          desc: str(e.desc, 60),
          amount: Math.round(+e.amount * 100) / 100,
          payer: e.payer,
          among: e.among.slice(),
          at: +e.at || 0,
        };
        if (e.kind === 'payment') o.kind = 'payment';
        if (o.kind && e.forgiven === true) o.forgiven = true; // pagamento perdoado: conta igual, carimbo PERDOADO
        if (typeof e.by === 'string') o.by = str(e.by, 30);
        if (okId(e.byId)) o.byId = e.byId; // quem anotou, pelo id: o `by` em texto fica pro item antigo
        if (e.shares && typeof e.shares === 'object') {
          o.shares = {};
          for (const id of o.among) o.shares[id] = Math.max(0, Math.round(+e.shares[id] || 0));
          // partes que não fecham o valor viram divisão igual: senão os saldos não somam zero
          if (o.among.reduce((s, id) => s + o.shares[id], 0) !== Math.round(o.amount * 100)) delete o.shares;
        }
        return o;
      });
    // item apagado guarda quem apagou e o que era; `to` é o item que tomou o lugar dele, numa edição;
    // `lostTo` marca a edição que perdeu pra outra feita ao mesmo tempo, e diz qual ganhou
    const gone = (Array.isArray(d.gone) ? d.gone : [])
      .filter((g) => g && okId(g.id) && Number.isFinite(+g.amount))
      .map((g) => {
        const o = {
          id: g.id,
          desc: str(g.desc, 60),
          amount: Math.round(+g.amount * 100) / 100,
          at: +g.at || 0,
          by: str(g.by, 30),
          goneAt: +g.goneAt || 0,
        };
        if (okId(g.byId)) o.byId = g.byId;
        if (okId(g.to)) o.to = g.to;
        if (okId(g.lostTo)) o.lostTo = g.lostTo;
        return o;
      });
    return {
      v: 2,
      name: str(d.name, 40),
      updatedAt: +d.updatedAt || 0,
      people,
      expenses,
      deleted: (Array.isArray(d.deleted) ? d.deleted : []).filter(okId),
      gone,
    };
  }
  // a sala como o Firebase guarda: ele devolve as chaves em ordem alfabética e não grava null, lista vazia nem
  // objeto vazio. O merge() devolve deleted: [] e gone: [], e o GET volta sem eles: sem podar, a sala parecia
  // sempre mudada e todo aparelho regravava ela inteira a cada poll (#427)
  /** @param {any} v @returns {any} */
  const poda = (v) => {
    if (v === null || typeof v !== 'object') return v ?? undefined;
    if (Array.isArray(v)) {
      const lista = v.map(poda);
      return lista.some((x) => x !== undefined) ? lista : undefined;
    }
    const o = Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, poda(v[k])])
        .filter(([, x]) => x !== undefined),
    );
    return Object.keys(o).length ? o : undefined;
  };
  // compara duas salas sem depender da ordem das chaves nem do que o Firebase joga fora
  const canon = (o) => JSON.stringify(poda(o));
  /** @param {Room|null} a @param {Room|null} b @returns {Room|null} */
  function merge(a, b) {
    a = clean(a);
    b = clean(b);
    if (!a) return b;
    if (!b) return a;
    const deleted = new Set([...(a.deleted || []), ...(b.deleted || [])]);
    const byId = (list) => {
      const m = new Map();
      for (const x of list || []) if (!deleted.has(x.id)) m.set(x.id, x);
      return m;
    };
    // editar troca o item por outro (`to`): dois aparelhos editando o mesmo item deixam dois
    // substitutos. Vale a edição mais nova, e o outro substituto sai também, senão o gasto conta duas vezes.
    // O que saiu fica no `gone` com `lostTo`: quem editou vê que a edição dela não valeu
    const gone = new Map();
    const todos = [...a.expenses, ...b.expenses];
    for (const g of [...a.gone, ...b.gone]) {
      if (!deleted.has(g.id)) continue;
      const o = gone.get(g.id);
      if (!o) gone.set(g.id, g);
      else if (o.to && g.to && o.to !== g.to) {
        const novo = g.goneAt > o.goneAt || (g.goneAt === o.goneAt && g.to > o.to); // empate: os dois aparelhos escolhem igual
        const [ganhou, perdeu] = novo ? [g, o] : [o, g];
        gone.set(g.id, ganhou);
        deleted.add(perdeu.to);
        const e = todos.find((x) => x.id === perdeu.to);
        if (e && !gone.has(e.id))
          gone.set(e.id, {
            id: e.id,
            desc: e.desc,
            amount: e.amount,
            at: e.at,
            by: perdeu.by,
            ...(perdeu.byId ? { byId: perdeu.byId } : {}),
            goneAt: perdeu.goneAt,
            lostTo: ganhou.to,
          });
      }
    }
    // quem está num gasto não sai da turma: o ✕ só olha este aparelho, e outro pode ter
    // acabado de pôr a pessoa num gasto. Tirar ela sumia com a parte dela da conta
    for (const e of [...a.expenses, ...b.expenses])
      if (!deleted.has(e.id)) for (const id of [e.payer, ...e.among]) deleted.delete(id);
    const people = new Map([...byId(a.people), ...byId(b.people)]);
    const expenses = new Map([...byId(a.expenses), ...byId(b.expenses)]);
    return {
      v: 2,
      name: a.name || b.name || '',
      updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0),
      people: [...people.values()].sort((x, y) => (x.at || 0) - (y.at || 0)),
      expenses: [...expenses.values()].sort((x, y) => x.at - y.at),
      deleted: [...deleted].slice(-500),
      gone: [...gone.values()].sort((x, y) => x.goneAt - y.goneAt).slice(-50),
    };
  }

  // o gasto fixo (?fixo), o número do zap (?numerozap), o apagar meus dados (?apagar) e o modo chato saíram: o
  // que eles deixaram no aparelho vai embora junto
  const SAIRAM = ['fixoOn', 'numeroZapOn', 'phones', 'apagarOn', 'boringMode'];
  if (SAIRAM.some((k) => k in device()))
    mexe(DEVICE, (o) => {
      for (const k of SAIRAM) delete o[k];
    });
  (() => {
    const q = new URLSearchParams(location.search);
    if (q.has('galera')) setDevice('galeraOn', q.get('galera') === '0' ? undefined : true);
  })();
  const temGalera = () => GALERA || emTeste() || device().galeraOn === true;
  (() => {
    const q = new URLSearchParams(location.search);
    if (q.has('mesa')) setDevice('mesaOn', q.get('mesa') === '0' ? undefined : true);
  })();
  const temMesa = () => MESA || emTeste() || device().mesaOn === true;
  const celularEscuro = matchMedia('(prefers-color-scheme: dark)');
  /** o tema que a pessoa escolheu, um dos de TEMAS */
  const temaEscolhido = () => {
    const t = device().tema || TEMA;
    return TEMAS.some(([id]) => id === t) ? t : ''; // o 'papel' gravado cai aqui também
  };
  /** o tema de agora: '' é o papel; o celular vira o neon ou o papel */
  let escuroVisto = celularEscuro.matches;
  const tema = () => {
    const t = temaEscolhido();
    if (t !== 'auto') return t;
    const escuro = celularEscuro.matches;
    // o Chrome engole o aviso de troca quando alguém lê o matches antes de ele avisar: quem leu primeiro repinta (issue #412)
    if (escuro !== escuroVisto) {
      escuroVisto = escuro;
      queueMicrotask(celularMudou);
    }
    return escuro ? 'neon' : '';
  };
  const ESCUROS = ['neon', 'grafite'];
  const temEscuro = () => ESCUROS.includes(tema());
  const BARRA = { '': '#6b4a2b', natal: '#123a2a', neon: '#0c0912', grafite: '#160f0b' };
  /** o natal muda a diva (de gorro) e as falas dela (ho ho ho) */
  const natal = () => tema() === 'natal';
  /** no tema natal, o 24 e o 25 são de Feliz Natal e o 31 e o 1º de Feliz Ano Novo: '' nos outros dias */
  const diaDeFesta = () => {
    if (!natal()) return '';
    const d = new Date(),
      m = d.getMonth(),
      dia = d.getDate();
    if (m === 11 && (dia === 24 || dia === 25)) return 'natal';
    if ((m === 11 && dia === 31) || (m === 0 && dia === 1)) return 'ano';
    return '';
  };
  /** o ano que a virada traz: no 31 é o que vem, no 1º é o que chegou */
  const anoNovo = () => new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0);
  /** a foto da diva das fichas: no natal ela vem de gorro. É a WebP de 288 px (3x da maior ficha da chuva), feita do
   * PNG de 512 pelo specs/gorro.cjs; o HTML não põe src na diva do recibo, senão no natal baixavam as duas (#438) */
  const diva = () => (natal() ? 'diva-natal.webp' : 'diva.webp');
  /** liga o tema no html, na barra do navegador e no botão do pé da nota; vale já, antes do primeiro render */
  const aplicaTema = () => {
    const t = tema(),
      nome = TEMAS.find(([id]) => id === temaEscolhido())?.[1];
    const html = document.documentElement;
    if (t) html.dataset.tema = t;
    else delete html.dataset.tema;
    html.toggleAttribute('data-escuro', temEscuro());
    for (const f of /** @type {NodeListOf<HTMLImageElement>} */ (
      document.querySelectorAll('img.stain, img[src^="diva"]')
    ))
      f.src = diva();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BARRA[t]);
    const rotulo = document.querySelector('#temaBtn span');
    if (rotulo) rotulo.textContent = diz`tema: ${diz(nome || '')}`;
  };
  /** o toque no tema: vai pro próximo da lista, e a nota se repinta com as cores de gente do tema novo */
  const trocaTema = () => {
    const i = TEMAS.findIndex(([id]) => id === temaEscolhido());
    // o papel fica gravado com nome: vazio, ele voltava pro padrão, que no fim do ano é o natal
    setDevice('tema', TEMAS[(i + 1) % TEMAS.length][0] || 'papel');
    aplicaTema();
    render();
  };
  aplicaTema();
  /** o "English" (ou "português") do pé da nota: a página recarrega na outra língua, sem o ?lang= do link */
  const trocaLingua = () => {
    setDevice('lang', EN ? 'pt' : 'en');
    const u = new URL(location.href);
    u.searchParams.delete('lang');
    history.replaceState(history.state, '', u);
    location.reload();
  };
  // o celular trocou de claro pra escuro (ou o contrário): no auto, a nota se repinta, as cores de gente junto
  function celularMudou() {
    aplicaTema();
    render();
  }
  celularEscuro.addEventListener('change', () => {
    escuroVisto = celularEscuro.matches;
    celularMudou();
  });

  // #endregion
  // #region o banco (sync)
  // ---------- o banco (Firebase via REST) ----------
  const setStatus = (msg, err) => {
    const el = $('#status');
    el.textContent = msg;
    el.classList.toggle('err', !!err);
  };
  /** a sala da tela é a do banco de agora: o rodapé diz o dia e a hora */
  const sincronizou = () => {
    const d = new Date();
    setStatus(
      diz`Sincronizado ${d.toLocaleDateString(LOCALE)} ${d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`,
    );
  };
  const roomUrl = (id) => `${DB}/rooms/${id}.json`;
  /** fetch no banco, com prazo: no 3G engasgado a conexão para sem dar erro, e quem espera (o sync, o quita, o anotar)
   *  ficava preso. Estourou, vira erro comum. O prazo vale até o fim da leitura da resposta, por isso o timer não
   *  se desliga. setTimeout e não AbortSignal.timeout(): o relógio falso dos testes adianta ele
   *  @param {string} url @param {RequestInit} [op] */
  const noBanco = (url, op = {}) => {
    const c = new AbortController();
    setTimeout(() => c.abort(new Error(SEM_REDE)), REDE_MS);
    return fetch(url, { ...op, signal: c.signal });
  };
  // a sala vem com o ETag dela: o sync grava com if-match, e se outro aparelho gravou entre
  // a baixada e a subida o banco responde 412 em vez de passar por cima do que ele gravou
  /** @returns {Promise<{ data: any, etag: string | null }>} */
  async function baixa(id) {
    const r = await noBanco(roomUrl(id), { cache: 'no-store', headers: { 'X-Firebase-ETag': 'true' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    if (data === null) throw Object.assign(new Error('não encontrado'), { notFound: true });
    return { data, etag: r.headers.get('ETag') };
  }
  const apiGet = async (id) => (await baixa(id)).data;
  /** @param {string} id @param {any} data @param {string | null} [etag] */
  async function apiPut(id, data, etag) {
    // passa pelo clean() na ida também: as regras do banco só aceitam a sala nesse formato
    // (nome até 40, pessoa até 30, item até 60…), e um campo a mais recusaria a gravação inteira
    // sem ?print=silent: o Firebase recusa ele junto do if-match, com 400, e nada grava
    const r = await noBanco(roomUrl(id), {
      method: 'PUT',
      headers: etag ? { 'if-match': etag } : {},
      body: JSON.stringify(clean(data)),
    });
    if (r.status === 412) throw Object.assign(new Error('mudou no meio'), { mudou: true });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  }

  // o merge() deixa o banco ganhar na mesma pessoa: o nome trocado aqui segura até o banco gravar ele
  /** @type {Record<string, string>} */ const renomes = {};
  function renomeia(st, remote) {
    for (const [id, nome] of Object.entries(renomes)) {
      const p = st.people.find((x) => x.id === id);
      if (p) p.name = nome;
      const r = remote && remote.people && remote.people.find((x) => x.id === id);
      if (!p || (r && r.name === nome)) delete renomes[id];
    }
    return st;
  }
  /** pagamento de `from` pra `to` @param {Expense} e @param {string} from @param {string} to */
  const mesmaDupla = (e, from, to) => e.kind === 'payment' && e.payer === from && e.among[0] === to;
  // conferir antes de gravar deixa uma brecha: os dois lados marcam juntos, cada um lê o banco sem o do outro, e o
  // merge() une os dois pagamentos por id. Por isso o pagamento que ainda não subiu se confere de novo a cada volta do
  // sync, contra a mesma leitura do if-match: se o outro gravar depois dela, dá 412 e a conferência se repete (#477)
  /** desconta dos pagamentos que ainda não subiram o que o outro lado marcou da mesma dívida; o que não sobra nada
   *  sai da nota. Conta pelo que se devia na hora do toque, e não pela dívida de agora: gasto novo no meio não muda
   *  o que já foi pago @param {Room} s @param {any} remote a sala que veio do banco @param {Unsent} porSubir
   *  @returns {{ e: Expense, resta: number }[]} os que mudaram, com o que ficou em centavos (0: saiu) */
  function semDobro(s, remote, porSubir) {
    const mudou = [],
      meus = Object.entries(porSubir);
    if (!meus.length) return mudou; // quase todo sync: nada esperando pra subir
    const doBanco = clean(remote)?.expenses || [];
    for (const [id, { owed, seen }] of meus) {
      const e = s.expenses.find((x) => x.id === id);
      // já subiu (mesmo que a resposta tenha se perdido), ou foi desfeito antes de subir
      if (!e || doBanco.some((x) => x.id === id)) {
        delete porSubir[id];
        continue;
      }
      const doOutro = doBanco
        .filter((x) => mesmaDupla(x, e.payer, e.among[0]) && !seen.includes(x.id) && !s.deleted.includes(x.id))
        .reduce((soma, x) => soma + centavos(x), 0);
      const resta = Math.min(centavos(e), owed - doOutro);
      if (resta === centavos(e)) continue;
      if (resta > MIGALHA) {
        e.amount = resta / 100;
        mudou.push({ e, resta });
        continue;
      }
      // vai pro deleted também: outra aba daqui pode ter ele na nota e subir de novo
      s.expenses = s.expenses.filter((x) => x.id !== id);
      s.deleted.push(id);
      delete porSubir[id];
      mudou.push({ e, resta: 0 });
    }
    return mudou;
  }
  /** da gaveta, só o que está inteiro @param {any} v @returns {Unsent} */
  const lePorSubir = (v) =>
    Object.fromEntries(
      Object.entries(v || {}).filter(([id, p]) => okId(id) && Number.isFinite(p?.owed) && Array.isArray(p.seen)),
    );
  const guardaPorSubir = () => setRoom('unsentPays', Object.keys(porSubir).length ? porSubir : undefined);
  /** a nota com o que veio do banco. Devolve o aviso do pagamento que o outro lado já tinha marcado, pra quem chama
   *  dar depois de desenhar @param {any} remote @returns {() => void} */
  function junta(remote) {
    state = renomeia(merge(state, remote), remote);
    const antes = Object.keys(porSubir).length;
    const mudou = semDobro(state, remote, porSubir);
    if (Object.keys(porSubir).length !== antes) guardaPorSubir();
    return () => {
      if (!mudou.length) return;
      const { e, resta } = mudou[mudou.length - 1];
      // o perdão não valeu: o cartão dele oferecia contar pro outro no zap
      if (e.forgiven && !resta && !semCartao() && $('#waAviso')) fechaPorFora();
      toast(resta ? diz`Parte já tava marcada: ficou ${comSifrao(resta)}` : diz('Esse pagamento já tava marcado'));
    };
  }
  async function sync() {
    // baixa, mescla e sobe se houver novidade
    if (!groupId) return;
    if (saving) {
      deNovo = true;
      return;
    }
    saving = true;
    /** @type {() => void} */ let terminou = () => {};
    emCurso = new Promise((ok) => (terminou = ok));
    let deuCerto = false;
    // trocou de evento sem recarregar (openGroup) com este em voo: o que volta do banco é da sala velha, e mesclado
    // na nota nova punha a gente e os gastos de um evento no outro, e gravava (#479). Desiste e roda de novo, pro novo
    const sala = groupId,
      trocou = () => groupId !== sala;
    try {
      // outro aparelho gravou no meio: baixa de novo e mescla por cima do que ele gravou
      for (let vez = 1; ; vez++) {
        const { data: remote, etag } = await baixa(sala);
        if (trocou()) break;
        const avisa = junta(remote);
        const agora = canon(state),
          changed = agora !== canon(remote);
        // nada mudou desde o último: refazer a nota (e ler e gravar o cache) travava o celular barato a cada 6 s (#435)
        if (agora !== desenhado) {
          cacheSave();
          render();
          avisaPagos();
          desenhado = agora;
        }
        avisa();
        if (!changed) break;
        try {
          await apiPut(sala, state, etag);
          break;
        } catch (e) {
          if (trocou()) break;
          if (!e.mudou || vez === 3) throw e;
        }
      }
      if (trocou()) {
        deNovo = deuCerto = true;
        return;
      }
      cutucaApi(); // o banco já tem o pagamento: agora a API acha ele lá
      deuCerto = true;
      sincronizou();
    } catch (e) {
      // o erro é da sala velha: o sumiu e o offline seriam ditos na nota nova
      if (trocou()) {
        deNovo = deuCerto = true;
        return;
      }
      if (e.notFound) return showLost();
      setStatus(diz`Offline · ${SEM_REDE}`, true);
    } finally {
      saving = false;
      terminou();
      // deu errado (sem rede, sumiu do banco): quem tenta de novo é o poll, não um sync atrás do outro
      const outro = deNovo && deuCerto;
      deNovo = false;
      if (outro) sync();
    }
  }
  // o banco de agora, pra conferir antes de gravar (o quitar, o já anotaram?). Com um sync em voo, o sync() volta
  // na hora, e a leitura dele pode ter saído do banco antes do outro aparelho marcar: espera ele e roda outro (#428)
  async function syncFresco() {
    // o fim de um pode emendar outro (o deNovo): espera até o banco ficar livre
    for (;;) {
      if (!saving) return sync();
      await emCurso;
    }
  }
  function commit() {
    state.updatedAt = Date.now();
    cacheSave();
    render();
    sync();
  }
  let tick = 0;
  function startPolling() {
    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (!document.hidden) {
        sync();
        if (++tick % 5 === 0) loadPixKeys();
      }
    }, POLL_MS);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync();
  });

  // #endregion
  // #region dinheiro
  // ---------- dinheiro ----------
  // dinheiro é sempre centavo inteiro. O banco guarda `amount` em reais (formato antigo),
  // então quem lê um gasto passa por centavos(e), e só os formatadores abaixo dividem por 100
  /** @param {{ amount: number }} e */
  const centavos = (e) => Math.round(e.amount * 100);
  /** 123456 → "1.234,56", ou "1,234.56" em inglês (sem sinal: quem chama diz se deve ou recebe) */
  const reais = (c) => {
    const [i, d] = (Math.abs(c) / 100).toFixed(2).split('.');
    return i.replace(/\B(?=(\d{3})+(?!\d))/g, EN ? ',' : '.') + (EN ? '.' : ',') + d;
  };
  /** 123456 → "R$ 1.234,56" */
  const comSifrao = (c) => (CURRENCY ? `${CURRENCY}\u00a0${reais(c)}` : reais(c));
  /** o R$ dos valores em html; em inglês, nada */
  const CIFRA = CURRENCY && `<span class="cur">${CURRENCY}</span>`;
  /** o mesmo, em html, com o R$ e o número em spans separados */
  const valorHtml = (c) => `${CIFRA}<span class="num">${reais(c)}</span>`;
  /** o que a pessoa digitou → centavos (ou NaN). No teclado do celular o separador é
   *  vírgula; aceita 12,50 e 1.234,56 além de 12.50. Em inglês, a vírgula é de milhar */
  const lerCentavos = (v) => {
    let s = String(v).trim().replace(/\s/g, '');
    if (!s) return NaN;
    if (EN) s = s.replace(/,/g, '');
    else if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    return Math.round(parseFloat(s) * 100);
  };
  // #endregion
  // #region a conta: saldos e quem paga quem (balances, settlements)
  // ---------- a conta: saldos e quem paga quem ----------
  const nameOf = (id) => (state.people.find((p) => p.id === id) || { name: '?' }).name;
  const quantos = (n) => (n === 1 ? diz('1 pessoa') : diz`${n} pessoas`);
  const nomeExiste = (n) => state.people.some((p) => p.name.toLowerCase() === n.toLowerCase());
  function shares(cents, ids) {
    const base = Math.floor(cents / ids.length),
      rem = cents - base * ids.length;
    const o = {};
    ids.forEach((id, i) => (o[id] = base + (i < rem ? 1 : 0)));
    return o;
  }
  /** quem pagou e entrou na divisão fica com o centavo que sobra: quem deve paga arredondado pra cima, todo mundo o
   *  mesmo valor (R$ 100,00 entre três: 33,34 pra cada um que deve, 33,32 pra quem pagou). Duas pessoas devendo
   *  diferente o que se dividiu igual fica esquisito @param {number} cents @param {string[]} ids @param {string} payer
   *  @returns {Record<string, number> | null} null quando não dá (quem pagou fora, ou valor miúdo demais) */
  function sharesDoPagante(cents, ids, payer) {
    const n = ids.length,
      cima = Math.ceil(cents / n),
      resto = cents - cima * (n - 1);
    if (!ids.includes(payer) || n < 2 || resto < 0) return null;
    /** @type {Record<string, number>} */ const o = {};
    for (const id of ids) o[id] = id === payer ? resto : cima;
    return o;
  }
  /** a divisão igual de um gasto novo: quem pagou fica com o centavo que sobra (`sharesDoPagante()`); quando ele
   *  não entrou, o centavo começa numa pessoa que anda com a posição do gasto na lista, e não sempre na primeira
   *  da turma. Fica gravado no `shares`: o `shares()` lido na hora continua igual, senão os saldos dos eventos
   *  antigos mudavam @param {number} cents @param {string[]} ids @param {number} pos @param {string} payer */
  function sharesGirando(cents, ids, pos, payer) {
    const doPagante = sharesDoPagante(cents, ids, payer);
    if (doPagante) return doPagante;
    const ini = pos % ids.length;
    const s = shares(
      cents,
      ids.map((_, i) => ids[(ini + i) % ids.length]),
    );
    /** @type {Record<string, number>} */ const o = {};
    for (const x of ids) o[x] = s[x];
    return o;
  }
  /** a divisão igual de um gasto que não fecha no centavo. Editou só a descrição (o mesmo valor, as mesmas pessoas e
   *  o mesmo pagante): o centavo fica com quem já estava; senão gira, pela posição `pos` do gasto (`sharesGirando()`)
   *  @param {Expense | undefined} velho o gasto antes da edição @param {Expense} exp @param {number} pos
   *  @returns {Record<string, number> | undefined} */
  function sharesDoIgual(velho, exp, pos) {
    const total = centavos(exp),
      igual =
        velho &&
        ehIgual(velho) &&
        centavos(velho) === total &&
        velho.among.join() === exp.among.join() &&
        velho.payer === exp.payer;
    if (igual) return velho.shares ? { ...velho.shares } : undefined;
    return sharesGirando(total, exp.among, pos, exp.payer);
  }
  /** dividido igual: sem `shares`, ou com o que o `sharesGirando()` grava quando sobra centavo
   *  @param {Expense} e */
  const ehIgual = (e) => {
    if (!e.shares) return true;
    const c = centavos(e),
      n = e.among.length,
      base = Math.floor(c / n);
    if (!n || c % n === 0 || Object.keys(e.shares).length !== n) return false;
    const doPagante = sharesDoPagante(c, e.among, e.payer);
    if (doPagante && e.among.every((id) => e.shares[id] === doPagante[id])) return true;
    const v = e.among.map((id) => e.shares[id]);
    return v.every((x) => x === base || x === base + 1) && v.reduce((a, b) => a + b, 0) === c;
  };
  const shareOf = (e, ids) => {
    if (e.shares) {
      const o = {};
      for (const id of ids) o[id] = e.shares[id] || 0;
      return o;
    }
    return shares(centavos(e), ids);
  };
  const howText = (e, name = nameOf, html = false) => {
    const loan = !e.among.includes(e.payer);
    if (!ehIgual(e)) return e.among.map((id) => `${name(id)} ${reais(e.shares[id] || 0)}`).join(', ');
    if (loan) {
      const quem = e.among.map(name).join(', ');
      return e.among.length === 1 ? diz`${quem} deve tudo` : diz`${quem} devem tudo`;
    }
    if (!html) return `÷${e.among.length}`;
    return `÷${e.among.length}<span class="who"> (${e.among.map(name).join(', ')})</span>`;
  };
  /** saldo em centavos por pessoa (positivo = a receber), na ordem da turma. É um Map, como no sw.js e no servidor:
   *  num objeto, o id só de números iria pra frente e mudaria quem paga quem nos empates (#452)
   *  @param {Room} s @returns {Map<string, number>} */
  function balances(s = state) {
    /** @type {Map<string, number>} */ const b = new Map(s.people.map((p) => [p.id, 0]));
    for (const e of s.expenses) soma(b, e);
    return semMigalha(b);
  }
  /** até 2 centavos ninguém cobra: o saldo miúdo vira zero. O que isso desequilibra (a soma tem que dar zero) vai
   *  pro maior saldo do lado que sobrou, quem mais tem a receber ou a pagar
   *  @param {Map<string, number>} b @returns {Map<string, number>} */
  function semMigalha(b) {
    for (const [k, v] of b) if (Math.abs(v) <= MIGALHA) b.set(k, 0);
    let sobra = 0;
    for (const v of b.values()) sobra += v;
    const maior = [...b.keys()]
      .filter((k) => Math.sign(b.get(k) || 0) === Math.sign(sobra))
      .sort((x, y) => Math.abs(b.get(y) || 0) - Math.abs(b.get(x) || 0))[0];
    if (sobra && maior) b.set(maior, (b.get(maior) || 0) - sobra);
    return b;
  }
  /** põe um gasto (ou pagamento) nos saldos @param {Map<string, number>} b @param {Expense} e */
  function soma(b, e) {
    const ids = e.among.filter((id) => b.has(id));
    if (!ids.length || !b.has(e.payer)) return;
    b.set(e.payer, (b.get(e.payer) || 0) + centavos(e));
    const sh = shareOf(e, ids);
    for (const id of ids) b.set(id, (b.get(id) || 0) - sh[id]);
  }
  /** quantos gastos, do começo, vão até a última vez que todo mundo ficou quite. Ali a
   *  conta zerou: as quitações de antes já foram acertadas e saem do Falta pagar @param {Room} s */
  function zerouEm(s = state) {
    /** @type {Map<string, number>} */ const b = new Map(s.people.map((p) => [p.id, 0]));
    let n = 0;
    s.expenses.forEach((e, i) => {
      soma(b, e);
      if ([...semMigalha(new Map(b)).values()].every((v) => v === 0)) n = i + 1;
    });
    return n;
  }
  /** quem paga quem: na fila, o maior devedor paga o maior credor. A fila é a do saldo só com os gastos, sem os
   *  pagamentos: pagar uma parte não muda a vez de ninguém, e o resto segue com as mesmas duplas (#507)
   *  @param {Map<string, number>} b @param {Room} s a sala de onde o `b` saiu @returns {Transfer[]} */
  function settlements(b, s = state) {
    const fila = balances({ ...s, expenses: s.expenses.filter((e) => e.kind !== 'payment') }),
      vez = (x, y) => Math.abs(fila.get(y.id) || 0) - Math.abs(fila.get(x.id) || 0);
    const d = [],
      c = [];
    for (const [id, v] of b) {
      if (v < 0) d.push({ id, c: -v });
      else if (v > 0) c.push({ id, c: v });
    }
    d.sort(vez);
    c.sort(vez);
    const out = [];
    let i = 0,
      j = 0;
    while (i < d.length && j < c.length) {
      const a = Math.min(d[i].c, c[j].c);
      out.push({ from: d[i].id, to: c[j].id, cents: a });
      d[i].c -= a;
      c[j].c -= a;
      if (!d[i].c) i++;
      if (!c[j].c) j++;
    }
    return out;
  }

  // #endregion
  // #region cores
  // ---------- cores ----------
  const PALETTE = [
    '#8a5345',
    '#3c7177',
    '#531c8a',
    '#a14b83',
    '#001bb2',
    '#2472b2',
    '#b224b2',
    '#4c3b75',
    '#751742',
    '#0050b2',
  ]; // matizes afastados entre si e longe do vermelho/verde (deve/recebe) e do âmbar dos botões
  // no modo escuro: os mesmos matizes com mais luz (em oklab), pra ler no papel escuro
  const PALETTE_ESCURO = [
    '#e6a594',
    '#82c4cc',
    '#cb99ff',
    '#f591d0',
    '#67acff',
    '#6ebeff',
    '#ff73ff',
    '#bcabf1',
    '#fe90b7',
    '#6bb7ff',
  ];
  // marca-texto: os mesmos matizes da PALETTE, bem mais firmes. No recibo em png o papel é
  // mais escuro e o zap ainda comprime: tom claro sumia no fundo (o de Fernando ficava a 10 dele).
  const MARKR = [
    '#eb8d75',
    '#75dfeb',
    '#b075eb',
    '#eb75c2',
    '#7587eb',
    '#75b6eb',
    '#eb75eb',
    '#9875eb',
    '#eb75ab',
    '#75aaeb',
  ];
  /** a posição da pessoa na lista: escolhe a cor dela */
  const indiceDaPessoa = (id) =>
    Math.max(
      0,
      state.people.findIndex((p) => p.id === id),
    );
  // da 11ª pessoa em diante a cor é gerada, pra nunca repetir: o matiz anda pela razão áurea
  // dentro da faixa do ciano ao magenta (longe do vermelho e do verde de deve/recebe e do âmbar),
  // e o claro/escuro alterna de três em três. As 10 primeiras ficam com as cores de sempre.
  /** @param {number} i */
  const matiz = (i) => (182 + (((i - PALETTE.length) * 0.618033988749895) % 1) * 153).toFixed(2);
  /** a cor de quem está na posição i @param {number} i */
  const corDe = (i) => {
    const [cores, sat, luz] = temEscuro() ? [PALETTE_ESCURO, 70, [72, 64, 79]] : [PALETTE, 55, [40, 31, 48]];
    return i < cores.length ? cores[i] : `hsl(${matiz(i)} ${sat}% ${luz[i % 3]}%)`;
  };
  /** o marca-texto de quem está na posição i @param {number} i */
  const forteDe = (i) => (i < MARKR.length ? MARKR[i] : `hsl(${matiz(i)} 80% ${[72, 64, 79][i % 3]}%)`);
  const colorOf = (id) => corDe(indiceDaPessoa(id));
  const markForte = (id) => forteDe(indiceDaPessoa(id)); // o mesmo tom, firme: recibo em png e a volta da caneta
  /** o nome da pessoa, na cor dela, pronto pra innerHTML */
  const nomeHtml = (id) => `<span class="nm" style="color:${colorOf(id)}">${esc(nameOf(id))}</span>`;
  const nomeHtmlPorNome = (name) => {
    const p = state.people.find((q) => q.name === name);
    return p ? nomeHtml(p.id) : esc(name);
  };
  // quem anotou vale pelo id (`byId`): o nome muda, o id não. Item antigo, ou regravado por um
  // aparelho de antes do id, só tem o nome em texto (`by`), e aí é pelo nome mesmo
  /** quem anotou ainda está na turma pelo id @param {Expense | Gone} x */
  const autorId = (x) => (x.byId && state.people.some((p) => p.id === x.byId) ? x.byId : '');
  /** foi essa pessoa que anotou @param {Expense | Gone} x @param {string | null} id */
  const anotouQuem = (x, id) => !!id && (x.byId ? x.byId === id : x.by === nameOf(id));
  /** o nome de quem anotou, o de hoje @param {Expense | Gone} x */
  const autorNome = (x) => (autorId(x) ? nameOf(x.byId || '') : x.by || '');
  /** o nome de quem anotou na cor da pessoa, pronto pra innerHTML @param {Expense | Gone} x */
  const autorHtml = (x) => (autorId(x) ? nomeHtml(autorId(x)) : nomeHtmlPorNome(x.by || ''));
  // #endregion
  // #region fila das animações
  // ---------- fila das animações ----------
  // nada anima fora da tela, e cada bloco entra na fila atrás do de cima: a nota se
  // preenche de cima pra baixo, na ordem em que a pessoa leria. Tudo que a fila guarda
  // mora em `anim`, e nota nova (outro evento, outra pessoa) começa de um `anim` zerado.
  // As horas são Date.now(): 0 = ainda não pegou a vez, -1 = dispensado
  const novaNota = () => ({
    nota: 0, // fim da fila das seções (Minha conta, itens, Falta pagar e a ficha)
    fila: 0, // fim da fila inteira, com o Sou Fulano e o ✎ depois das seções
    fim: 0, // quando a última animação acaba de fato, pra quem quer a tela parada
    mine: 0,
    itens: 0,
    settle: 0,
    risco: 0,
    sou: 0,
    fab: 0, // a vez de cada bloco
    naTela: { mine: false, itens: false, settle: false },
    riscos: new Map(), // pagamento -> quando o risco dele começa (pode ser no futuro)
    marcas: new Map(), // pagamento novo -> quando o marca-texto passa nele, depois dos riscos
    pix: new Map(), // pessoa -> quando o copiar pix dela brota
    cutucas: [], // timers do Sou Fulano e do ✎
    viuItens: false, // a linha dos itens convida com um verbo ("ver os 3 itens") até a pessoa abrir
    tocouOk: false, // tocou num ✔ ou copiar pix: o convite da piscada já foi respondido
    natal: null, // pisca-pisca de natal dessa vez: o sorteio de atraso de cada linha, ou null
    suave: false, // quem já conhece a linha dos itens ganha só um toquinho na setinha
    /** @type {{ pts: number[][], ms: number, t0: number } | null} */
    falha: null, // a falha do neon do quite que está rolando
    falhaEm: 0, // quando vem a próxima
  });
  let anim = novaNota();
  const RISCO_MS = 550,
    RISCO_GAP = 130;
  // o que chegou desde a última visita: o marca-texto passa (400 ms) e o "novo" se escreve na margem (300 ms, a partir
  // dos 300), uma linha atrás da outra
  const MARCA_MS = 600,
    MARCA_GAP = 300,
    TREME_MS = 2500; // a volta do tremidinho do "novo" (o --nt, no style.css)
  // a caneta é rápida, mas não escreve dois traços ao mesmo tempo: cada volta começa
  // quando a anterior fecha, dentro da linha e de uma linha pra outra
  const DESENHA_MS = 180,
    DESENHA_GAP = 180,
    VOLTA_GAP = 360;
  const ANOTA_MS = 2200,
    ANOTA_RESPIRO = 2500,
    SOU_MS = 1200;
  const APERTO_MS = 1600,
    APERTO_LEAD = 300; // a linha dos itens vira botão e afunda uma vez
  let seguraRisco = false; // quitação acabou de sair: espera o cartão de 'quitado!' fechar
  /** uma seção pega a vez atrás da anterior. `dur` é o quanto ela segura a fila (a entrada
   *  do próximo), `total` é quanto ela dura de fato. Seção que chega na tela atrasada (o
   *  Falta pagar abaixo da dobra) entra atrás das seções, não atrás do Sou Fulano e do ✎ */
  const agenda = (dur, total = dur) => {
    const t = Math.max(Date.now(), anim.nota);
    anim.nota = t + dur;
    anim.fila = Math.max(anim.fila, anim.nota);
    anim.fim = Math.max(anim.fim, t + total);
    return t;
  };
  /** o ✎ e o Sou Fulano não dividem a tela com ninguém: esperam tudo acabar e um respiro */
  const calmo = (dur, respiro) => {
    const t = Math.max(anim.fila, Math.max(Date.now(), anim.fim) + respiro);
    anim.fila = anim.fim = t + dur;
    return t;
  };
  /** a classe entra na hora marcada, mas só com o botão na tela; fora dela, espera ele voltar */
  const cutuca = (el, cls, t) => {
    if (semMovimento()) return;
    const vai = () => {
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= innerHeight) return false;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      return true;
    };
    const olha = () => {
      if (vai()) removeEventListener('scroll', olha);
    };
    anim.cutucas.push(
      setTimeout(
        () => {
          if (!vai()) addEventListener('scroll', olha, { passive: true });
        },
        Math.max(0, t - Date.now()),
      ),
    );
  };
  const hash32 = (txt) => {
    let h = 2166136261;
    for (const ch of txt) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    return (h ^ (h >>> 15)) >>> 0;
  };
  const stampStyle = (id) => {
    const h = hash32(id);
    const rot = (h % 15) - 10,
      dy = ((h >>> 8) % 5) - 2;
    // as quitações que já estavam na nota ganham a hora delas em cascata quando o #settle
    // pega a vez na fila. Aqui só entra uma quitação feita agora, e só sem cartão por
    // cima: escondida, a pessoa só veria o resultado
    if (!anim.riscos.has(id) && anim.risco && !seguraRisco && semCartao()) anim.riscos.set(id, Date.now());
    // o #settle é refeito a cada render: o atraso negativo retoma o risco de onde estava
    const t = anim.riscos.get(id),
      dt = t === undefined ? Infinity : Date.now() - t;
    return {
      cls: dt < RISCO_MS ? ' novo' : '',
      css: `--rot:${rot}deg;--dy:${dy}px`,
      rd: dt < RISCO_MS ? `--rd:${-dt}ms` : '',
    };
  };
  /** o marca-texto do pagamento novo: a classe e o atraso, retomando de onde estava se o #settle for refeito */
  const marcaStyle = (id) => {
    const t = anim.marcas.get(id),
      dt = t === undefined ? Infinity : Date.now() - t;
    return dt < MARCA_MS ? { cls: ' marca', css: `;--nd:${-dt}ms` } : { cls: '', css: '' };
  };
  /** traço de marca-texto feito à mão: ângulo, altura e pontas tortas, fixos por linha */
  const markStyle = (seed, color) => {
    const h = hash32(seed),
      g = (bit, min, span) => min + (((h >>> bit) & 15) / 15) * span;
    return (
      `--mk:${color};--mka:${g(0, 177.8, 1.2).toFixed(1)}deg;--mkb:${g(4, 181, 1.2).toFixed(1)}deg;` +
      `--mkt:${g(8, 17, 5).toFixed(0)}%;--mke:${g(12, 78, 5).toFixed(0)}%;--mku:${g(16, 22, 5).toFixed(0)}%;--mkf:${g(20, 73, 5).toFixed(0)}%;` +
      `--mkw:${g(24, 95, 5).toFixed(0)}%;--mkv:${g(2, 92, 6).toFixed(0)}%;--mkx:${g(6, 0, 4).toFixed(0)}%;--mky:${g(10, 2, 6).toFixed(0)}%;--mkz:${g(14, -2, 4).toFixed(0)}px`
    );
  };
  // pagamento novo pra quem está vendo vira aviso, uma vez só. A gaveta guarda os ids já
  // vistos (de qualquer pessoa, senão trocar de nome avisava o passado dos outros); na
  // primeira vez vale o lastSeen: avisa só o que caiu depois da última visita
  function avisaPagos() {
    const pays = state.expenses.filter((e) => e.kind === 'payment');
    const r = room();
    const vistos = new Set(
      Array.isArray(r.paysSeen) ? r.paysSeen : pays.filter((e) => !lastSeen || e.at <= lastSeen).map((e) => e.id),
    );
    const novos = pays.filter((e) => !vistos.has(e.id));
    if (!novos.length && Array.isArray(r.paysSeen)) return;
    setRoom('paysSeen', [...vistos, ...novos.map((e) => e.id)].slice(-200));
    const pra = novos.filter((e) => me && !e.forgiven && e.among[0] === me && e.payer !== me && !anotouQuem(e, me));
    // perdão avisa o outro lado: quem devia e ficou quite sem tocar em nada
    const perdoes = novos.filter((e) => me && e.forgiven && e.payer === me && !anotouQuem(e, me));
    if (!pra.length && perdoes.length) {
      const credores = [...new Set(perdoes.map((e) => nameOf(e.among[0])))],
        nomes = juntaNomes(credores);
      const soma = comSifrao(perdoes.reduce((s, e) => s + centavos(e), 0));
      toast(
        credores.length > 1 ? diz`🙏 ${nomes} perdoaram teus ${soma}` : diz`🙏 ${nomes} perdoou teus ${soma}`,
        5000,
        'recebe',
      );
    }
    if (!pra.length) return;
    const total = comSifrao(pra.reduce((s, e) => s + centavos(e), 0));
    const quem = [...new Set(pra.map((e) => nameOf(e.payer)))];
    toast(
      quem.length === 1 ? diz`💸 ${quem[0]} te pagou ${total}` : diz`💸 ${juntaNomes(quem)} te pagaram ${total}`,
      5000,
      'recebe',
    );
  }
  const markSeen = () => {
    if (groupId) setRoom('lastSeen', Date.now());
  };
  window.addEventListener('pagehide', markSeen);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) markSeen();
  });
  // #endregion
  // #region desenhos (ícones)
  // ---------- desenhos (ícones) ----------
  const KEY_SVG =
    '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M12.65 10A6 6 0 0 0 1 12a6 6 0 0 0 11.65 2H18v3h4v-7h-9.35zM7 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>';
  const PIX_SVG =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M11.917 11.71a2.046 2.046 0 0 1-1.454-.602l-2.1-2.1a.4.4 0 0 0-.551 0l-2.108 2.108a2.044 2.044 0 0 1-1.454.602h-.414l2.66 2.66c.83.83 2.177.83 3.007 0l2.667-2.668h-.253zM4.25 4.282c.55 0 1.066.214 1.454.602l2.108 2.108a.39.39 0 0 0 .552 0l2.1-2.1a2.044 2.044 0 0 1 1.453-.602h.253L9.503 1.623a2.127 2.127 0 0 0-3.007 0l-2.66 2.66h.414zM14.377 6.496l-1.612-1.612a.307.307 0 0 1-.114.023h-.733c-.379 0-.75.154-1.017.422l-2.1 2.1a1.005 1.005 0 0 1-1.425 0L5.268 5.32a1.448 1.448 0 0 0-1.018-.422h-.9a.306.306 0 0 1-.109-.021L1.623 6.496c-.83.83-.83 2.177 0 3.008l1.618 1.618a.305.305 0 0 1 .108-.022h.901c.38 0 .75-.153 1.018-.421L7.375 8.57a1.034 1.034 0 0 1 1.426 0l2.1 2.1c.267.268.638.421 1.017.421h.733c.04 0 .079.01.114.024l1.612-1.612c.83-.83.83-2.178 0-3.008z"/></svg>';
  // o Compartilhar do Safari: quadrado aberto com a seta saindo pra cima
  const SHARE_SVG =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8"/></svg>';
  // o Adicionar à Tela de Início: quadrado arredondado com um mais
  const MAIS_SVG =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  // o admin (o painel do dono, atrás do ?testes): uma chave
  const CHAVE_SVG =
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/></svg>';
  // o instalar: a seta descendo pra bandeja
  const BAIXAR_SVG =
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 11l5 5 5-5M4 20h16"/></svg>';
  // o compartilhar do ✎ de baixo: três bolinhas ligadas
  const CHAMA_SVG =
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.6 13.4 15.4 17.4M15.4 6.6 8.6 10.6"/></svg>';
  const LAPIS_SVG =
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><path d="M16.4 3.9a2 2 0 0 1 2.8 2.8L8.1 17.8l-3.6.9.9-3.6L16.4 3.9Z"/><path d="M16 18h6M19 15v6"/></svg>';
  const WA_SVG =
    '<svg class="wa" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>';
  // #endregion
  // #region pix
  // ---------- pix ----------
  // o cobrar mexe mais ligeiro que o ✔ paguei, e o perdoar abre mais ligeiro que o copiar pix
  const COBRA_MS = 550,
    BROTA_MS = 220;
  const PIX_MS = 420,
    PISCA_MS = 900,
    PISCA_GAP = 320; // uma piscada só, uma linha atrás da outra
  // pisca-pisca de natal: o cordão corre defasado linha a linha, em duas ondas (as pares
  // numa frequência, as ímpares na `.b` do CSS, mais ligeira), e o fecho vem pra todas
  // juntas depois de uma pausa que conta da última linha. Cada linha sorteia um tico de atraso
  const FECHO_EM = 3300,
    FECHO_MS = 1500,
    NATAL_JIT = 90,
    FECHO_JIT = 45;
  const PISCA_LEAD = 420; // o quanto a fila reserva além da última piscada começar
  const pixUrl = (pid, child = '', sala = groupId) => `${DB}/pix/${sala}/${pid}${child}.json`;
  /** grava a chave no banco com o tok deste aparelho (chave vazia apaga) @returns {Promise<Response>} */
  const gravaPix = (sala, pid, key, tok) =>
    noBanco(pixUrl(pid, '', sala), { method: 'PUT', body: JSON.stringify({ key, tok }) });
  async function loadPixKeys() {
    if (EN) return; // lá fora não tem pix: sem as chaves (e com o pixReady desligado) nada de pix aparece na tela
    /** @type {Record<string, string>} */ const out = {};
    const sala = groupId;
    await Promise.all(
      state.people.map(async (p) => {
        // rede engasgou ou o banco falhou: fica a chave que já tinha. Só some quando o banco diz que não tem
        if (pixKeys[p.id]) out[p.id] = pixKeys[p.id];
        try {
          const r = await noBanco(pixUrl(p.id, '/key'), { cache: 'no-store' });
          if (r.ok) {
            const v = await r.json();
            const k = typeof v === 'string' ? validPixKey(v) : null;
            if (k) out[p.id] = k;
            else delete out[p.id];
          }
        } catch {}
      }),
    );
    if (groupId !== sala) return; // trocou de evento no meio: as chaves são do outro (#479)
    const changed = JSON.stringify(out) !== JSON.stringify(pixKeys) || !pixReady,
      primeira = !pixReady;
    pixKeys = out;
    pixReady = true;
    if (changed) render();
    // quem recebe trocou de chave com o Quitar? aberto: o QR na tela não pode seguir mandando pra antiga
    if (changed && $('#quitaQr')) $('#quitaValor').dispatchEvent(new Event('input'));
    // o quem é você aberto antes das chaves chegarem ficava sem a parte do pix. Aberto mesmo: o cartão
    // fechado guarda o html, e o #whoSel de quem já escolheu o nome reabria o cartão por cima da nota (#334)
    if (primeira && quemAberto() && !$('#whoPix')) showWho();
    chaveSozinha();
  }
  function validPixKey(k) {
    k = k.trim();
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return k.toLowerCase();
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(k) && /^[\x20-\x7e]+$/.test(k)) return k.toLowerCase();
    return celularPix(k) || cpfPix(k);
  }
  /** celular com DDD vira a chave pix no formato do BCB (+55DDDNÚMERO). CPF não entra aqui: escrito
   *  como CPF, ou 11 dígitos sem o +55 que fecham o dígito de CPF (aí vale o CPF; pra celular, põe o +55) */
  function celularPix(k) {
    if (!/^[\d\s()+.-]+$/.test(k) || /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(k)) return null;
    const d = k.replace(/\D/g, ''),
      n = d.length === 13 && d.startsWith('55') ? d.slice(2) : d.length === 11 ? d : '';
    if (!/^[1-9]{2}9\d{8}$/.test(n)) return null;
    if (d.length === 11 && !k.startsWith('+') && cpfValido(n)) return null;
    return '+55' + n;
  }
  /** CPF, com pontos ou sem, vira os 11 números (o formato da chave CPF no BCB). Todo mundo com o link vê a chave:
   *  o savePix só grava depois do aviso, e o aparelho não lembra ela pra outros eventos */
  function cpfPix(k) {
    if (!/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(k)) return null;
    const d = k.replace(/\D/g, '');
    return cpfValido(d) ? d : null;
  }
  const ehCpf = (key) => /^\d{11}$/.test(key);
  /** os dois dígitos verificadores do CPF batem */
  function cpfValido(c) {
    if (/^(\d)\1{10}$/.test(c)) return false;
    const dv = (n) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i);
      return ((s * 10) % 11) % 10;
    };
    return dv(9) === +c[9] && dv(10) === +c[10];
  }
  async function savePix() {
    if (!me) return showWho();
    // a chave fica à vista de todo mundo do evento: celular passa (o grupo já tem o número), CPF só depois
    // do aviso. O erro fica no próprio cartão, que não fecha — um toast no pé da tela a pessoa nem via
    const k = await askText(
      'Chave Pix',
      '',
      'celular, e-mail ou chave aleatória',
      pixKeys[me] || minhaChave(),
      'salvar',
      (v) => !!validPixKey(v),
      '✋ isso não é chave pix ✋',
    );
    if (k === null) return;
    const key = validPixKey(k);
    if (!key) return;
    if (ehCpf(key) && !(await ask('Usar o CPF?', 'todo mundo com o link do evento vai ver o seu CPF.', 'pode mostrar')))
      return;
    await putPix(me, key);
  }
  /** a chave que o dono cadastrou neste aparelho, se ainda serve e se quem eu sou aqui (ou `nome`) é ele: pros
   *  outros nomes o aparelho não sugere nada. A chave lembrada antes do pixName é do dono */
  const minhaChave = (nome = temMe() ? nameOf(me) : '') => {
    // CPF não se oferece nem entra sozinho: cada evento pede o aviso de novo
    let k = (typeof device().pixKey === 'string' && validPixKey(device().pixKey)) || '';
    if (ehCpf(k)) k = '';
    const dela = typeof device().pixName === 'string' && device().pixName ? device().pixName : dono().nome;
    return k && nome && buscaNome(nome) === buscaNome(dela) && souDono(nome) ? k : '';
  };
  /** o dono em PIX_DIRETO eventos ou mais nem toca: a chave dele entra sozinha, uma vez por evento */
  const chaveTentada = new Set();
  function chaveSozinha() {
    if (!pixReady || !temMe() || pixKeys[me] || chaveTentada.has(groupId)) return;
    if (!minhaChave() || dono().n < PIX_DIRETO) return;
    chaveTentada.add(groupId);
    usaMinhaChave();
  }
  /** a chave que o aparelho já conhece entra num toque, sem o cartão: o botão mostra ela antes */
  async function usaMinhaChave() {
    const k = minhaChave();
    if (!me) return showWho();
    if (!k) return savePix();
    if (pondoPix) return;
    pondoPix = true;
    try {
      await putPix(me, k);
    } finally {
      pondoPix = false;
    }
  }
  /** o botão de um toque, com a chave à vista (cortada no fim, se não cabe), pra ninguém publicar a errada sem ver */
  const botaoMinhaChave = (id, k) =>
    `<button class="ico amb minha" id="${id}">${PIX_SVG}${KEY_SVG} usar minha chave pix ·&nbsp;<span class="chave">${esc(k)}</span></button>`;
  async function putPix(pid, key) {
    const sala = groupId, // a digital e a rede demoram: o evento, a pessoa e a chave de antes são os de quando tocou
      eu = me,
      nome = nameOf(eu),
      velha = pixKeys[pid];
    let tok = (room().pixTokens || {})[pid];
    if (typeof tok !== 'string' || !tok) {
      // com a digital, o tok sai dela e volta depois de limpar o navegador; sem, é sorteado como sempre.
      // A chave que já tinha tok sorteado continua com ele: a digital só entra no cadastro novo
      const d = await tokDaDigital(sala, pid, true);
      if (d) setDevice('pixDigital', d.id);
      const novo = (tok = d ? d.tok : sorteia(32));
      // sem o tok no aparelho, a chave que subir fica presa pra sempre: aparelho cheio não manda nada
      const gravou = mexe(roomKey(sala), (o) => {
        (o.pixTokens ||= {})[pid] = novo;
      });
      if (!gravou) return toast('O celular tá sem espaço: a chave não salvou');
      // o primeiro tok pede pro navegador não limpar o aparelho sozinho, que leva o tok junto
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    }
    try {
      const r = await gravaPix(sala, pid, key, tok);
      if (r.status === 401 || r.status === 403)
        return toast('Essa chave foi cadastrada em outro aparelho: só ele troca');
      if (!r.ok) return toast('A chave não salvou, tenta de novo');
      // a minha chave fica lembrada no aparelho, pra oferecer no próximo evento (só a chave: o tok é de cada evento)
      if (pid === eu) {
        // o CPF não fica lembrado (minhaChave): a chave de antes continua pros outros eventos
        if (key && !ehCpf(key)) {
          setDevice('pixKey', key);
          setDevice('pixName', nome);
        } else if (!key && device().pixKey === velha) {
          setDevice('pixKey', undefined);
          setDevice('pixName', undefined);
        }
      }
      // apagar grava a chave vazia: o nó fica, e a regra deixa qualquer aparelho cadastrar de novo
      // Trocou de evento no meio: a nota aberta é outra, e as chaves dela também (#480)
      if (groupId === sala) {
        if (key) pixKeys[pid] = key;
        else delete pixKeys[pid];
        render();
        // o quem é você aberto enquanto a chave subia ainda oferecia cadastrar: passa a mostrar a chave (#334)
        if (quemAberto()) showWho();
      }
      toast(key ? 'Pix salvo. Agora é só esperar cair.' : 'Chave apagada.');
    } catch (e) {
      toast('A chave não salvou, tenta de novo');
    }
  }
  // Pix copia e cola (BR Code EMV) com valor
  function crc16(str) {
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
        crc &= 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }
  const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
  function pixCode(key, name, cents) {
    const recebedor =
      name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9 ]/g, '')
        .trim()
        .toUpperCase()
        .slice(0, 25) || 'RECEBEDOR';
    const p =
      tlv('00', '01') +
      tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', key)) +
      tlv('52', '0000') +
      tlv('53', '986') +
      tlv('54', (cents / 100).toFixed(2)) +
      tlv('58', 'BR') +
      tlv('59', recebedor) +
      tlv('60', 'BRASIL') +
      tlv('62', tlv('05', '***')) +
      '6304';
    return p + crc16(p);
  }
  // valor digitado como no app do banco: os dígitos entram pela direita, pelos centavos
  // (5 → 0,05, 50 → 0,50, 5000 → 50,00), que é o costume de quem usa app de banco.
  // Refaz o campo inteiro a cada tecla, então apagar tira o último dígito
  const mascara = (el) => {
    const d = el.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
    el.value = d ? reais(+d) : '';
  };
  // na captura, antes de quem lê o campo (o quanto falta das partes)
  document.addEventListener(
    'input',
    (ev) => {
      const t = /** @type {HTMLInputElement} */ (ev.target);
      if (t.matches && t.matches('#amount, #sharesBox input[data-share], #quitaValor')) mascara(t);
    },
    true,
  );
  // frases de boteco: sorteadas uma vez por abertura, escolhidas pelo estado da conta
  const SIGNOFF = EN?.SIGNOFF || {
    owe: [
      'Paga logo, meu bem.',
      'Fiado só amanhã, meu amor.',
      'Não aceito cheque, viu?',
      'Fechar o app não paga a conta.',
      'Bebeu, pagou, minha flor.',
      'Pendura não, meu bem.',
      'Hoje não fio, amanhã sim.',
      'O pix tá aberto, minha flor.',
      'Paga que a próxima rodada sai mais rápido.',
      'Tá lisa? Paga assim mesmo, meu bem.',
      'Devendo e pedindo outra? Ousada.',
      'Paga logo, que o grupo já tá marcando o próximo.',
    ],
    owed: [
      'Cobra sem dó, meu bem.',
      'Cobrar não é feio. Feio é esquecer.',
      'Sem juros. Por enquanto.',
      'Fiado é confiança. Confiança tem prazo.',
      'Amigos, amigos, pix à parte.',
      'Anota que eu cobro, meu bem.',
      'O caderninho não esquece, minha flor.',
      'Espero o pix sentada, meu amor.',
      'Cobra com carinho, mas cobra.',
      'Tô lisa, mas tô com crédito.',
      'Pendura tem limite, viu?',
      'Quem me deve que me pague, meu bem.',
    ],
    even: [
      'Tá limpa. Pode sentar.',
      'Casa limpa, meu amor.',
      'Valeu, meu bem!',
      'Deus te pague, minha flor.',
      'Nada no caderninho, meu bem.',
      'Lisa, mas de nome limpo.',
      'Pode pedir mais uma, minha flor.',
      'Nome limpo no balcão, meu anjo.',
      'Nem deve, nem cobra. Raridade.',
    ],
    all: [
      'Casa fechada, todo mundo quite. Benção!',
      'Ninguém deve nada. Milagre!',
      'Zerou. Bora abrir outra, meu bem?',
      'Caderninho zerado. Benção!',
      'Todo mundo pagou. Quem diria, meu bem.',
      'Ninguém pendurado. Pode fechar o caderno.',
      'Pode baixar a porta, tá tudo pago.',
    ],
    none: [
      'Valeu, meu bem!',
      'Volte sempre, minha flor!',
      'Aberto até o último pagar, viu?',
      'Senta que a casa é sua, meu bem.',
      'Diz quem tu é que eu mostro a conta.',
      'Aqui fiado só com nome, meu amor.',
      'Entra, minha flor, a cerveja tá gelada.',
    ],
  };
  // no tema natal a diva veste o gorro: as mesmas situações, em ho ho ho
  /** @type {typeof SIGNOFF} */
  const SIGNOFF_NATAL = {
    owe: [
      'Paga antes da ceia, que depois ninguém lembra.',
      'Então é Natal. E o pix, você fez?',
      'O 13º caiu? Então o pix também.',
      'É pavê ou pacumê? É pix, meu bem.',
      'Papai Noel não aceita fiado, viu?',
      'Ho ho, quem deve fica sem presente.',
      'Dívida é uva-passa: ninguém quer.',
      'Na lista dos bonzinhos só quem paga.',
      'Devendo e pedindo panetone? Ousada.',
    ],
    owed: [
      'Natal é tempo de dar. Pix, no caso.',
      'Dívida não é amigo secreto: todo mundo sabe quem é.',
      'Cobra antes que o 13º evapore.',
      'Conferi a lista duas vezes, viu?',
      'Ho ho ho, espero o pix na chaminé.',
      'O caderninho é a lista do Noel.',
      'Ho ho, meu presente é o teu pix.',
      'Ho ho ho, quem não paga ganha carvão.',
      'Pedi pro Noel só o meu de volta.',
    ],
    even: [
      'Feliz Natal. Tua parte tá paga.',
      'Na lista dos bonzinhos, minha flor.',
      'Sem dívida e sem uva-passa.',
      'Ho ho, pode repetir a rabanada.',
      'Conta zerada, ceia em paz.',
      'Quite! Noel te deve um presente.',
    ],
    all: [
      'Todo mundo pagou. Milagre de Natal!',
      'Até o tio do pavê pagou. Benção!',
      'Tudo pago. Agora é pavê ou pacumê?',
      'Todo mundo quite. Pode abrir o panetone.',
      'Zerou! Bora abrir a do réveillon?',
      'Pode desligar o pisca-pisca, tá pago.',
      'Ninguém deve. Pode servir o pavê.',
    ],
    none: [
      'Diz teu nome que eu procuro na lista.',
      'Amigo secreto aqui não: diz teu nome.',
      'Entra, flor, a rabanada tá quentinha.',
      'Diz quem tu é, que o Noel anota.',
      'Sem nome não tem presente, meu amor.',
      'Senta, a ceia é tua. A conta também.',
    ],
  };
  // no 24 e no 25, só Feliz Natal
  /** @type {typeof SIGNOFF} */
  const SIGNOFF_DIA_NATAL = {
    owe: [
      'Feliz Natal! Agora paga, meu bem.',
      'Feliz Natal. O pix também vale presente.',
      'Feliz Natal! Meu presente? Teu pix.',
    ],
    owed: [
      'Feliz Natal! Quem me deve, me paga.',
      'Ho ho ho, Feliz Natal, cadê meu pix?',
      'Feliz Natal, e o Noel anotou tudo.',
    ],
    even: ['Feliz Natal de nome limpo.'],
    all: ['Feliz Natal! Ninguém deve nada.', 'Ho ho ho! Feliz Natal, tá tudo pago.'],
    none: ['Feliz Natal! Diz quem tu é, meu bem.'],
  };
  /** no 31 e no 1º, Feliz Ano Novo, com o ano que chega @param {number} a @returns {typeof SIGNOFF} */
  const signoffAnoNovo = (a) => ({
    owe: [
      `Feliz ${a}! Começa o ano sem dívida.`,
      'Pula sete ondas e paga o pix, meu bem.',
      'Ano novo, pix velho: paga, meu bem.',
    ],
    owed: [
      `Feliz ${a}! Quem me deve, me paga.`,
      'Ano novo, cobrança velha, meu bem.',
      'Na virada eu pedi: meu pix de volta.',
    ],
    even: ['Ano novo de nome limpo.', 'Ano novo, caderninho em branco.'],
    all: [`Feliz ${a}! Todo mundo quite.`, 'Virou o ano sem dívida. Milagre!'],
    none: [`Feliz ${a}! Diz quem tu é, meu bem.`, 'Senta, que o ano tá só começando.'],
  });
  // #endregion
  // #region aviso no celular
  // ---------- aviso no celular (push) ----------
  // quem liga o aviso fica sabendo no celular do pagamento pra ele e do gasto novo com ele. Todo pagamento
  // marcado e todo gasto anotado cutuca a API (servidor/), que relê o evento no banco e manda um push vazio pro
  // celular de quem recebeu (ou de quem divide e de quem pagou o gasto). O sw.js acorda, lê no próprio banco o
  // que mudou e escreve o aviso. A página nunca espera a API: falhou, falhou
  /** pagamentos e gastos anotados aqui que a API ainda não soube @type {Set<string>} */ const aAvisar = new Set();
  /** chamado depois que o sync gravou: o banco já tem o pagamento (ou o gasto), a API acha ele lá */
  function cutucaApi() {
    for (const id of aAvisar) {
      aAvisar.delete(id);
      if (!state.expenses.some((e) => e.id === id)) continue; // desfeito antes de subir
      fetch(API + '/avisa', { method: 'POST', keepalive: true, body: JSON.stringify({ sala: groupId, id }) }).catch(
        () => {},
      );
    }
  }
  /** no iPhone o push só existe com o app na tela de início: no Safari o 🔔 ensina a instalar */
  const iPhoneSemApp = () => ehIOS() && !jaInstalado() && !iOSSemPush();
  /** antes do 16.4 o iPhone não tem push nem instalado: o 🔔 não teria o que ensinar */
  const iOSSemPush = () => {
    const v = navigator.userAgent.match(/OS (\d+)_(\d+)/);
    return !!v && (+v[1] < 16 || (+v[1] === 16 && +v[2] < 4));
  };
  /** o navegador sabe receber push, ou é um iPhone que vai saber depois de instalar */
  const temAviso = () =>
    iPhoneSemApp() ||
    ('Notification' in window &&
      'PushManager' in window &&
      'serviceWorker' in navigator &&
      (!ehIOS() || jaInstalado()));
  const avisoLigado = () =>
    !!me && room().pushOn === me && 'Notification' in window && Notification.permission === 'granted';
  /** a gaveta do sw.js: (sala, quem, código) de cada evento com aviso ligado, que o push lê sem a página aberta,
   * e a bolinha do ícone ({ sala: 'bolinha', n, eu }) */
  const avisosDb = (modo, f) =>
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
  // o aviso sai do sw.js, que não lê o localStorage: a língua escolhida vai pra gaveta dele
  if (device().lang && 'indexedDB' in window)
    avisosDb('readwrite', (st) => st.put({ sala: 'lingua', lang: device().lang })).catch(() => {});
  /** a chave VAPID vem em base64url; o subscribe quer os bytes */
  const bytesDe = (b) =>
    Uint8Array.from(atob(b.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b.length % 4)) % 4)), (c) =>
      c.charCodeAt(0),
    );
  /** o segredo dos avisos desse evento: quem ligou primeiro manda, como o tok do pix */
  const pushTok = (sala) => {
    let tok = gaveta(roomKey(sala)).pushTok;
    if (typeof tok !== 'string' || !/^[a-z0-9]{16,64}$/.test(tok)) {
      const novo = (tok = sorteia(32));
      mexe(roomKey(sala), (o) => {
        o.pushTok = novo;
      });
    }
    return tok;
  };
  /** a API com o mesmo prazo do banco: sem ele o "Apagando…" ficava preso na rede engasgada */
  const postaApi = (rota, corpo) => {
    const c = new AbortController();
    setTimeout(() => c.abort(new Error(SEM_REDE)), REDE_MS);
    return fetch(API + rota, { method: 'POST', body: JSON.stringify(corpo), signal: c.signal });
  };
  /** esquecer o evento desliga o aviso dele: sai da API e da gaveta do sw.js, senão o celular seguia tocando por um
   *  evento que nem está mais na lista. O pushTok fica (quem inscreve primeiro manda: é ele que religa), e o pushTry
   *  marca a pessoa, pra o aviso não religar sozinho quando o link trouxer o evento de volta @param {string} id */
  async function desligaAviso(id) {
    const k = roomKey(id),
      { pushOn: quem, pushTok: tok } = gaveta(k);
    if (!okId(quem)) return;
    mexe(k, (o) => {
      delete o.pushOn;
      o.pushTry = quem;
    });
    await avisosDb('readwrite', (s) => s.delete(id)).catch(() => {});
    if (typeof tok !== 'string' || !('serviceWorker' in navigator)) return;
    // sem service worker o ready nunca chega: o prazo da rede segura
    const prazo = new Promise((ok) => setTimeout(ok, REDE_MS, null)),
      reg = await Promise.race([navigator.serviceWorker.ready, prazo]),
      sub = reg && (await reg.pushManager.getSubscription().catch(() => null));
    if (sub)
      await fetch(API + '/desinscreve', {
        method: 'POST',
        keepalive: true, // esquecer o evento aberto troca de página logo em seguida
        body: JSON.stringify({ sala: id, pessoa: quem, endpoint: sub.endpoint, tok }),
      }).catch(() => {});
  }
  /** quem esqueceu evento antes do esquecer desligar o aviso: ao abrir o site, desliga o de cada esquecido */
  function desligaEsquecidos() {
    let ks = [];
    try {
      ks = Object.keys(localStorage);
    } catch {}
    for (const k of ks) {
      const id = k.slice(DEVICE.length + 1),
        o = k.startsWith(DEVICE + ':') && /^[0-9a-f]{64}$/.test(id) ? gaveta(k) : {};
      if (o.hidden && o.pushOn) desligaAviso(id);
    }
  }
  let mexendoAviso = false;
  /** quem já disse sim ao 🔔 neste aparelho não é perguntado de novo: os outros eventos em que recebe ligam sozinhos */
  const jaDisseSim = () =>
    device().avisoSim === true && 'Notification' in window && Notification.permission === 'granted';
  /** o 🔔 de Minha conta: pede permissão e inscreve (ligado, o botão some). `calado` é o liga sozinho de quem
   *  já disse sim: sem convite, sem pedir permissão e sem toast, e tenta uma vez por pessoa em cada evento */
  async function tocaAviso(calado = false) {
    if (!me || !groupId || mexendoAviso) return;
    if (avisoLigado()) return;
    if (calado) {
      if (!jaDisseSim() || room().pushTry === me) return;
      setRoom('pushTry', me);
    }
    if (!calado && iPhoneSemApp()) {
      // o app da Tela de Início não enxerga o que o Safari guardou: abre sem evento, e o link é que leva
      // até ele (digitar o nome lá criaria outro evento). Fora do Safari, o "copiar o link" já é esse link
      ensinaInstalar(
        `${diz('No iPhone o aviso só chega com o tô lisa instalado. Copia o link, instala, cola o link lá dentro e toca no 🔔.')}${foraDoSafari() ? '' : ` <a class="link" id="instEvLink" role="button" tabindex="0">${diz('copiar link do evento')}</a>`}`,
      );
      const link = $('#instEvLink');
      if (link)
        link.onclick = () =>
          copia(shareUrl(me), diz('Link copiado. Cola no tô lisa instalado.'), diz('Link do evento'));
      return;
    }
    // ligar demora, e dá pra trocar de evento no meio: tudo daqui pra baixo é do evento em que tocou (#480)
    const quem = me,
      sala = groupId,
      code = roomName,
      nome = calado ? '' : nameOf(quem); // sozinho não fala nada, e a nota pode nem ter chegado
    mexendoAviso = true;
    try {
      // no Android dá pra receber sem instalar, mas instalado o aviso abre o app: aproveita o toque e convida, uma vez só
      if (!calado && convite && !device().installPrompted && !jaInstalado()) {
        await pedeInstalar().catch(() => false);
        // demorou no convite, o toque venceu: sem ele o navegador esconde o pedido de permissão
        if (navigator.userActivation && !navigator.userActivation.isActive)
          return toast(diz('Agora toca no 🔔 de novo pra ligar o aviso'));
      }
      if (!calado && (await Notification.requestPermission()) !== 'granted')
        return toast(diz('O navegador barrou o aviso. Libera nas configurações dele.'));
      await navigator.serviceWorker.register('sw.js');
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const r = await fetch(API + '/chave');
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const { chave } = await r.json();
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDe(chave) });
      }
      const tok = pushTok(sala),
        antes = gaveta(roomKey(sala)).pushOn;
      await avisosDb('readwrite', (s) => s.put({ sala, me: quem, code, db: DB }));
      const r = await postaApi('/inscreve', { sala, pessoa: quem, sub: sub.toJSON(), tok });
      if (r.status === 403) return calado || toast(diz`O aviso de ${nome} tá ligado em outro celular`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      // trocou de pessoa neste aparelho: o aviso da anterior sai, senão ela continuava chegando aqui
      if (typeof antes === 'string' && antes !== quem)
        postaApi('/desinscreve', { sala, pessoa: antes, endpoint: sub.endpoint, tok }).catch(() => {});
      mexe(roomKey(sala), (o) => {
        o.pushOn = quem;
      });
      setDevice('avisoSim', true);
      render();
      if (!calado) toast(diz('Aviso ligado 🔔 gasto contigo e pix pra ti chegam aqui'));
    } catch {
      if (!calado) toast(diz('Não deu pra ligar o aviso agora'));
    } finally {
      mexendoAviso = false;
    }
  }

  // #endregion
  // #region a nota (render)
  // ---------- a nota (render) ----------
  const luck = Math.random();
  const pick = (list) => list[Math.floor(luck * list.length)];
  /** o subtítulo do cabeçalho muda com o saldo de quem está vendo */
  function subtitulo(hasMe, bal) {
    const festa = diaDeFesta(),
      oi = festa === 'natal' ? 'feliz natal' : `feliz ${anoNovo()}`;
    if (festa) return !hasMe || bal > 0 ? `${oi}, quem me deve?` : bal < 0 ? `${oi}, devo a quem?` : `${oi}, tô quite!`;
    const n = natal();
    if (!hasMe || bal > 0) return n ? 'ho ho ho, quem me deve?' : diz('quem me deve?');
    if (bal < 0) return n ? 'pra quem eu devo, noel?' : diz('pra quem eu devo?');
    return n ? 'tô na lista dos bonzinhos' : diz('mas não devo a ninguém');
  }
  /** a lista de frases do rodapé que combina com a situação */
  function frasesDoRodape(hasMe, bal, allEven) {
    const festa = diaDeFesta(),
      f =
        festa === 'natal'
          ? SIGNOFF_DIA_NATAL
          : festa === 'ano'
            ? signoffAnoNovo(anoNovo())
            : natal()
              ? SIGNOFF_NATAL
              : SIGNOFF;
    if (allEven) return f.all;
    if (!hasMe) return f.none;
    if (bal < 0) return f.owe;
    if (bal > 0) return f.owed;
    return f.even;
  }
  const temMe = () => !!me && state.people.some((p) => p.id === me);
  /** quem eu sou nos meus outros eventos (lido ao abrir este): a turma trazida leva os mesmos ids @type {Set<string>} */
  let meusIds = new Set();
  /** quem eu devo ser aqui, pelo que o aparelho sabe: a pessoa que eu já sou em outro evento (mesmo id) ou a do
   *  nome do dono do aparelho. Dois ids batendo, nada. `certo` entra sozinho (ao abrir o evento, e no render,
   *  quando a pessoa aparece depois); sem certeza (o dono de um evento só, ou o último nome que escolhi), ao abrir
   *  o evento o aparelho pergunta. O "Sou Fulano" do cabeçalho troca num toque
   *  @returns {{ p: Person, certo: boolean } | null} */
  function palpite() {
    if (temMe()) return null;
    const porId = state.people.filter((p) => meusIds.has(p.id));
    if (porId.length) return porId.length === 1 ? { p: porId[0], certo: true } : null;
    const d = dono(),
      nome = d.nome || (typeof device().myName === 'string' ? device().myName : '');
    const p = nome && state.people.find((x) => buscaNome(x.name) === buscaNome(nome));
    return p ? { p, certo: !!d.nome && d.n >= DONO_CERTO } : null;
  }
  /** o dono de um evento só: o aparelho pergunta uma vez se sou ele, e o "não" fica guardado neste evento
   *  @param {Person} p */
  function perguntaSeSou(p) {
    if (room().naoSou === p.id) return;
    overlay(`<h2 class="pergunta">${diz`Você é ${nomeHtml(p.id)}?`}</h2>
      <button id="souSim" class="big">${diz('sou eu')}</button>
      <div class="c voltar"><button id="souNao" class="ghost">${diz('não sou')}</button></div>`);
    $('#souSim').onclick = () => souEu(p.id);
    $('#souNao').onclick = () => {
      setRoom('naoSou', p.id);
      closeOverlay();
    };
    overlayCancel = () => setRoom('naoSou', p.id);
  }
  /** chegou depois da última visita e foi outra pessoa que anotou */
  const ehNovo = (e) => lastSeen > 0 && e.at > lastSeen && !anotouQuem(e, me);
  /** o "novo" de caneta na margem. A linha que leva ele ganha a classe `nv` (a faixa de marca-texto atrás): a etiqueta
   *  fica fora do fluxo e o nome não sai do alinhamento dos outros. Ela treme de tempos em tempos (TREME_MS); a linha é
   *  refeita a cada sync, e o atraso negativo pelo relógio segura o compasso em vez de recomeçar a volta */
  const etiqueta = (txt) => `<span class="tag" style="--nt:${-(Date.now() % TREME_MS)}ms">${txt}</span>`;
  const tagNovo = (e) => (ehNovo(e) ? etiqueta(diz('novo')) : '');
  /** foi editado depois da última visita, e por outra pessoa @param {Gone | undefined} g */
  const tagMudou = (g) =>
    g && lastSeen > 0 && g.goneAt > lastSeen && !anotouQuem(g, me) ? etiqueta(diz('mudou')) : '';
  /** uma linha da nota: texto à esquerda, pontinhos, valor à direita (`vat` são atributos a mais no valor) */
  const linha = (l, v, cls = '', extra = '', style = '', vat = '') =>
    `<div class="row ${cls}"${style ? ` style="${style}"` : ''}><span class="l">${l}</span><span class="d"></span><span class="v"${vat}>${v}</span>${extra}</div>`;

  /** redesenha a nota inteira a partir do `state`. Roda a cada mudança e no sync que trouxe novidade.
   *  Os agenda…() no meio põem as animações na fila, na ordem em que a página se lê.
   *  A ORDEM DAS CHAMADAS IMPORTA: cada agenda…() pega a vez atrás do anterior, e o
   *  agendaSouEFab() mede na tela as seções que as chamadas de cima acabaram de mostrar.
   *  Trocar a ordem não dá erro nenhum, só bagunça a fila das animações */
  function render() {
    if (!state) return;
    // o palpite entra sozinho: criei o evento e pus o meu nome no Quem vai?, já sou eu. Com cartão aberto
    // (o próprio Quem vai?) ou ainda abrindo (o &quem= do link vem antes), espera: o render de depois resolve
    if (!temMe() && semCartao() && !$('#app').classList.contains('loading')) {
      const sug = palpite();
      if (sug && sug.certo) return souEu(sug.p.id);
    }
    const hasMe = temMe();
    const vazio = state.expenses.length === 0; // sem nada anotado, Minha conta e Itens só teriam zeros: somem
    const saldo = balances(),
      acerto = settlements(saldo),
      bal = hasMe ? saldo.get(me) || 0 : 0;
    const allEven = state.people.length > 0 && !vazio && [...saldo.values()].every((v) => v === 0);
    // todo mundo quite: a rodada que acabou de zerar fica à vista; gasto novo depois disso recomeça do zero
    const pays = state.expenses
      .slice(allEven ? 0 : zerouEm())
      .filter((e) => e.kind === 'payment')
      .reverse();
    const nMeus = acerto.filter((t) => t.from === me).length;

    viraQuite(hasMe, bal);
    // no natal, a conta que acabou de zerar pra todo mundo ganha uma nevasca
    if (allEven && tinhaDivida && natal()) nevasca();
    if (!vazio) tinhaDivida = !allEven;
    renderCabecalho(hasMe, bal, allEven);
    renderChegada(hasMe);
    if (hasMe && !vazio) renderMinha(bal, acerto);
    else $('#mine').classList.add('hidden');
    mostraSecoes(hasMe, bal, vazio, allEven, pays.length > 0);
    agendaConviteItens(hasMe);
    renderLinhaPix(hasMe, bal);
    renderForm();
    agendaFaltaPagar(pays, nMeus);
    agendaSouEFab(hasMe);
    renderAcerto(hasMe, acerto, pays, nMeus);
    renderItens();
    atualizaBolinha();
    atualizaCodigo();
  }
  // a minha conta zerou com a página aberta: a nota se arruma de cima pra baixo, a caixa do quite, a linha dos itens,
  // o título (que se reescreve à máquina) e as linhas do Falta pagar. Quem quitou espera o cartão do Quitado! fechar.
  // A caixa e as linhas são refeitas a cada render: o --vq (quanto já passou) retoma a animação de onde estava
  let virou = { nota: '', bal: 0, pendente: false, em: 0 };
  const VIRA_MS = 1500; // a passagem inteira, até a última linha do Falta pagar (o vira do style.css: .99s + .35s)
  /** o atraso do vira de quem é refeito, `agora - em` depois de virar. Passada a passagem é sempre o mesmo valor (as
   *  animações já acabaram, e o `both` segura o fim): o render sem mudança não toca no estilo da nota (#435)
   *  @param {number} em @param {number} agora */
  const vqDe = (em, agora) => (agora - em < VIRA_MS ? `${em - agora}ms` : `-${VIRA_MS}ms`);
  function viraQuite(hasMe, bal) {
    const nota = `${groupId}|${me}`,
      app = $('#app');
    if (virou.nota !== nota) {
      virou = { nota, bal, pendente: false, em: 0 };
      return app.classList.remove('virou');
    }
    if (hasMe && bal === 0 && virou.bal !== 0) virou.pendente = true;
    virou.bal = bal;
    // atrás do cartão a nota nova fica escondida: ela entra quando ele fecha
    app.classList.toggle('vaiVirar', virou.pendente && !semMovimento());
    if (virou.pendente && semCartao() && !seguraRisco && !semMovimento()) {
      virou.pendente = false;
      virou.em = Date.now();
      app.classList.remove('vaiVirar');
      app.classList.remove('virou');
      void app.offsetWidth; // tirar e pôr no mesmo quadro recomeça as animações de quem não é refeito
      app.classList.add('virou');
    }
    // só em quem usa, e só quando muda: no #app, invalidava o estilo da nota inteira a cada render
    const vq = vqDe(virou.em, Date.now());
    for (const el of [$('#mineRows'), $('#settle')])
      if (el.style.getPropertyValue('--vq') !== vq) el.style.setProperty('--vq', vq);
  }
  /** o nome do evento, o "Sou Fulano", o subtítulo e a frase do rodapé */
  /** no natal, tocar no título faz o gorro do Ô dar uma pirueta, com um ho ho ho @param {HTMLElement} t */
  function voaGorro(t) {
    if (!natal() || semMovimento() || t.classList.contains('digitando') || t.classList.contains('voa')) return;
    t.classList.add('voa');
    setTimeout(() => t.classList.remove('voa'), GORRO_MS);
  }
  /** a neve engrossa por uns segundos, por cima de tudo, e some sozinha */
  function nevasca() {
    if (semMovimento() || $('.nevasca')) return;
    document.body.insertAdjacentHTML('beforeend', '<div class="nevasca" aria-hidden="true"></div>');
    setTimeout(() => $('.nevasca')?.remove(), NEVASCA_MS);
  }
  function renderCabecalho(hasMe, bal, allEven) {
    const nome = evento() || '—';
    if ($('#roomLabel').textContent !== nome) $('#roomLabel').textContent = nome;
    document.title = evento() ? `${evento()} · ${diz('tô lisa')}` : diz('tô lisa · quem me deve?');
    $('#roomLabel').onclick = () => showGate();
    // só reescreve quando muda: refazer o nó a cada sync reiniciava o balancinho do botão
    const wl = $('#whoLine');
    const html = hasMe
      ? `${diz('Sou')} <a class="link" id="whoBtn" style="color:${colorOf(me)}" role="button" tabindex="0">${esc(nameOf(me))}</a>`
      : // com gente, quem chega escolhe nos nomes do topo da nota; sem ninguém, o cabeçalho chama pra lista
        !state.people.length
        ? `<a class="link amb" id="whoBtn" role="button" tabindex="0">${diz('Quem é você?')}</a>`
        : '';
    if (wl.dataset.k !== html) {
      // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
      wl.innerHTML = html;
      wl.dataset.k = html;
    }
    // evento sem ninguém começa pela lista de gente; com gente, é só dizer qual você é
    if ($('#whoBtn')) $('#whoBtn').onclick = () => (state.people.length ? showWho() : showSetup());
    // medir força o layout: só quando o texto muda. A largura da tela (a fonte que chega, o celular que gira) é do
    // ResizeObserver do #eventLine
    const el = $('#eventLine'),
      k = `${nome}|${html}`;
    if (el.dataset.k !== k) {
      el.dataset.k = k;
      separaCabecalho();
    }
    if ($('#tagline')) $('#tagline').textContent = subtitulo(hasMe, bal);
    const frase = $('#signoff');
    // todo mundo quite: a frase do rodapé é o convite pro próximo rolê
    if (frase && allEven && hasMe)
      // eslint-disable-next-line no-unsanitized/property -- só frase do app
      frase.innerHTML = `<a class="link" id="proxRole" role="button" tabindex="0">${diz('Zerou. Bora abrir outra, meu bem?')}</a>`;
    else if (frase) frase.textContent = pick(frasesDoRodape(hasMe, bal, allEven));
  }
  /** o " · " entre o evento e o "Sou": quebrando a linha, ele sobrava sozinho no fim da de cima, então some. Some
   *  sem sair do lugar (visibility, no style.css): saindo, a quebra podia se desfazer e os dois ficavam se alternando */
  function separaCabecalho() {
    const quem = $('#whoLine').getClientRects()[0],
      ev = [...$('#roomLabel').getClientRects()].pop();
    $('#eventLine').classList.toggle('quebrou', !!quem && !!ev && quem.top > ev.top + ev.height / 2);
  }
  if ('ResizeObserver' in window) new ResizeObserver(() => separaCabecalho()).observe($('#eventLine'));
  /** um botão por pessoa, numa cápsula com contorno e pontinho na cor dela, com o id em data-<attr>
   *  @param {Person[]} gente @param {string} attr */
  function linkpras(gente, attr) {
    return `<div class="linkpras">${gente.map((p) => `<button class="linkpra" data-${attr}="${p.id}" style="--cor:${colorOf(p.id)}"><i></i><span>${esc(p.name)}</span></button>`).join('')}</div>`;
  }
  /** quem chega pelo link do grupo ainda não é ninguém: no topo da nota, um nome por pessoa,
   *  na cor dela, e o "não tô aqui" pra quem falta na lista. É convite, não cartão: ninguém é
   *  interrompido na chegada, e some quando a pessoa diz quem é */
  function renderChegada(hasMe) {
    const el = $('#chegada'),
      quer = !hasMe && state.people.length > 0;
    const html = quer
      ? `<h2 class="corte">${diz('Quem é você?')}</h2>
      ${linkpras(state.people, 'chegou')}
      <div class="c"><a class="link" id="chegouFora" role="button" tabindex="0">${diz('não tô aqui')}</a></div><div class="hr"></div>`
      : '';
    el.classList.toggle('hidden', !quer);
    if (el.dataset.k === html) return;
    // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
    el.innerHTML = html;
    el.dataset.k = html;
    for (const b of inputs('#chegada [data-chegou]'))
      b.onclick = () => {
        souEu(b.dataset.chegou);
        const m = $('#mine');
        if (!m.classList.contains('hidden')) m.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth' });
      };
    if (quer) $('#chegouFora').onclick = showSetup;
  }
  /** o que aparece e o que some: o ✎, o zap, a ficha, o Falta pagar e os itens */
  function mostraSecoes(hasMe, bal, vazio, allEven, temPago) {
    $('#fab').classList.toggle('hidden', !hasMe); // anotar é de quem já disse quem é
    $('#fab').classList.add('chamando'); // o ✎ fica âmbar o tempo todo
    $('#waBtn').classList.toggle('so', !hasMe); // sozinho o zap encosta na esquerda
    // quem chega pelo link vê só o Quem é você?: a conta aparece depois que diz quem é
    const chegando = !hasMe && state.people.length > 0,
      semConta = vazio || chegando;
    // o compartilhar vem desde a nota vazia: sem comanda ainda, mas com o link e o QR, que a turma da mesa usa logo
    // a ficha só entra em nota com conta, que tem o código de barras pra ela cair. A cor é a situação:
    // deve (vermelho), recebe (verde), quite (rosa); sem nome, âmbar
    const f = $('.stain');
    if (f) {
      f.classList.toggle('hidden', semConta);
      f.classList.toggle('deve', hasMe && bal < 0);
      f.classList.toggle('recebe', hasMe && bal > 0);
      f.classList.toggle('quite', hasMe && bal === 0);
    }
    // todo mundo quite já é dito em Minha conta: o Falta pagar vira os últimos pagamentos, e some se não tem nenhum
    const semAcerto = (allEven && !temPago) || chegando;
    trocaTituloAcerto(allEven ? diz('Pagamentos') : diz('Falta pagar'));
    $('#settleHead').classList.toggle('hidden', vazio || semAcerto);
    $('#settle').classList.toggle('hidden', semAcerto);
    $('#settleHr').classList.toggle('hidden', semAcerto);
    $('#itemsSec').classList.toggle('hidden', vazio || chegando); // quem está quite também quer ver no que gastou
    // o subtítulo de cima e o rodapé (recado, código de barras e sincronizado) só vêm com a conta
    for (const s of ['#tagline', '#fecho', '#bars', '#status']) $(s).classList.toggle('hidden', semConta);
  }
  let tituloAcerto = { nome: diz('Falta pagar'), sala: '', t: 0 };
  /** o Falta pagar vira Pagamentos (e volta) à máquina de escrever: apaga a palavra e escreve a outra, com as linhas
   *  dos lados paradas. Na chegada, escondido ou com movimento reduzido troca seco; com cartão aberto espera ele fechar, que
   *  renderiza de novo
   *  @param {string} nome */
  function trocaTituloAcerto(nome) {
    const h = $('#settleHead'),
      el = /** @type {HTMLElement} */ (h.querySelector('span'));
    h.setAttribute('aria-label', nome); // o leitor de tela lê o nome inteiro, não a palavra pela metade
    const seco = () => {
      el.textContent = nome;
      el.classList.remove('digitando');
      el.style.minWidth = '';
    };
    // o evento que acabou de abrir já chega com o nome certo: a troca é pra quem viu a conta virar
    const chegou = tituloAcerto.sala !== (groupId || '');
    if (!chegou && tituloAcerto.nome === nome) return;
    clearTimeout(tituloAcerto.t);
    if (chegou || h.classList.contains('hidden') || semMovimento()) {
      tituloAcerto = { nome, sala: groupId || '', t: 0 };
      return seco();
    }
    if (!semCartao() || seguraRisco) return;
    tituloAcerto.nome = nome;
    // a palavra mais larga segura o lugar, pra as linhas dos lados não andarem a cada letra
    let txt = el.textContent || '';
    el.textContent = nome;
    const largura = el.offsetWidth;
    el.textContent = txt;
    el.style.minWidth = Math.max(largura, el.offsetWidth) + 'px';
    el.classList.add('digitando');
    const passo = () => {
      const apaga = !nome.startsWith(txt);
      txt = apaga ? txt.slice(0, -1) : nome.slice(0, txt.length + 1);
      el.textContent = txt;
      if (txt === nome) return (tituloAcerto.t = setTimeout(seco, 400));
      // apaga de enfiada, como quem segura a tecla; escreve no ritmo de gente
      tituloAcerto.t = setTimeout(passo, apaga ? (txt ? 45 : 300) : 70 + Math.random() * 70);
    };
    // na passagem pro quite, espera o título chegar na cascata
    tituloAcerto.t = setTimeout(passo, $('#app').classList.contains('virou') ? 650 : 250);
  }
  /** o convite da linha dos itens pega a vez entre Minha conta e o Falta pagar, como na
   *  página. Com cartão aberto ele espera: os itens aparecem por trás e o convite furava a
   *  fila. Lista já aberta dispensa o convite; quem já abriu antes, ou já veio mais de
   *  APERTO_VISITAS vezes, ganha só um toquinho na setinha */
  function agendaConviteItens(hasMe) {
    if (!anim.itens && itemsOpen) anim.itens = -1;
    if (anim.naTela.itens && !anim.itens && hasMe && semCartao() && !$('#itemsSec').classList.contains('hidden')) {
      anim.suave = !!device().itemsOpened || visitas > APERTO_VISITAS;
      anim.itens = agenda(APERTO_LEAD, APERTO_MS);
    }
  }
  /** o "cadastrar chave pix", pra quem recebe e ainda não tem chave; com a chave de outro evento no
   *  aparelho, vira o "usar minha chave pix", de um toque. Ele desce de debaixo
   *  do título; a altura vem um quadro depois do conteúdo, senão a transição não tem de onde sair */
  function renderLinhaPix(hasMe, bal) {
    const quer = hasMe && bal > 0 && !pixKeys[me] && pixReady,
      k = minhaChave();
    const html = !quer
      ? ''
      : k
        ? botaoMinhaChave('pixBtn', k)
        : `<button class="ico amb" id="pixBtn">${PIX_SVG}${KEY_SVG} cadastrar chave pix</button>`;
    const pl = $('#pixLine');
    if (!html) {
      if (pl.dataset.k && !pl.classList.contains('gone')) {
        pl.classList.add('gone');
        setTimeout(() => {
          if (pl.classList.contains('gone')) {
            pl.innerHTML = '';
            pl.dataset.k = '';
            pl.classList.remove('cheio');
          }
        }, 450);
      }
    } else {
      pl.classList.remove('gone');
      if (pl.dataset.k !== html) {
        // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
        pl.innerHTML = html;
        pl.dataset.k = html;
        requestAnimationFrame(() => pl.classList.add('cheio'));
      }
    }
    if ($('#pixBtn')) $('#pixBtn').onclick = usaMinhaChave;
  }
  /** o Falta pagar entra na fila atrás de Minha conta: primeiro as voltas do círculo (em
   *  cima), depois os riscos das quitações (embaixo), de cima pra baixo */
  function agendaFaltaPagar(pays, nMeus) {
    if (!anim.naTela.settle || anim.settle || seguraRisco || !semCartao()) return;
    anim.settle = agenda(nMeus ? (nMeus - 1) * VOLTA_GAP + DESENHA_GAP + DESENHA_MS : 0);
    anim.risco = agenda(pays.length ? (pays.length - 1) * RISCO_GAP + RISCO_MS : 0);
    pays.forEach((e, i) => anim.riscos.set(e.id, anim.risco + i * RISCO_GAP));
    // depois dos riscos, o marca-texto passa nos pagamentos que chegaram desde a última visita
    const novos = pays.filter(ehNovo);
    const t = agenda(novos.length ? (novos.length - 1) * MARCA_GAP + MARCA_MS : 0);
    novos.forEach((e, i) => anim.marcas.set(e.id, t + i * MARCA_GAP));
  }
  /** com a fila no fim, o Sou Fulano sublinha e, com a tela parada um tempo, o ✎ se
   *  apresenta. Só depois que cada seção à vista pegou a vez, senão o ✎ furava a fila */
  function agendaSouEFab(hasMe) {
    const aVista = (el) => {
      if (el.classList.contains('hidden')) return false;
      const r = el.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0;
    };
    const pegaram =
      (!aVista($('#mine')) || anim.naTela.mine) &&
      (!aVista($('#itemsSec')) || anim.naTela.itens) &&
      (!aVista($('#settle')) || anim.naTela.settle);
    if (!pegaram || $('#app').classList.contains('loading') || !hasMe || anim.fab || ficha.vem() || !semCartao())
      return;
    if (!anim.sou) {
      anim.sou = calmo(SOU_MS, 0);
      cutuca($('#whoBtn'), 'cutuca', anim.sou);
    }
    if ((+device().fabTaps || 0) < 3) {
      anim.fab = calmo(ANOTA_MS, ANOTA_RESPIRO);
      cutuca($('#fab'), 'pulsa', anim.fab);
    } else anim.fab = -1;
  }
  /** Minha conta: o saldo de quem está vendo e, devendo, um ✔ e um copiar pix por pessoa */
  function renderMinha(bal, acerto) {
    $('#mine').classList.remove('hidden');
    $('#mine h2').classList.toggle('hidden', bal === 0); // o "tudo quite!" se explica sozinho
    const meus = bal < 0 ? acerto.filter((t) => t.from === me) : [],
      recebe = bal > 0 ? acerto.filter((t) => t.to === me) : [];
    agendaMinha(meus, recebe.length);
    // o copiar pix corre por fora da fila: brota de trás do ✔ assim que a chave chega, e
    // brotar já conta que chegou (nada de spinner). O #mineRows é refeito a cada poll: o
    // atraso negativo retoma a animação de onde estava, aqui e na piscada
    const botaoCopiarPix = (t) => {
      if (!pixReady || !pixKeys[t.to]) return '';
      if (!anim.pix.has(t.to)) anim.pix.set(t.to, Date.now());
      const dt = Date.now() - anim.pix.get(t.to);
      const br = dt < PIX_MS ? ` brota" style="animation-delay:${-dt}ms` : '';
      return `<button class="ico${br}" data-pix="${t.to}|${t.cents}" title="copiar pix">${PIX_SVG} copiar pix</button>`;
    };
    // toda linha pisca, tenha chave de pix ou não: a conta é a mesma. Uma atrás da outra
    const botaoPaguei = (t, i) => {
      const esp = i * PISCA_GAP,
        dt = anim.mine ? Date.now() - anim.mine : Infinity;
      const natal = anim.natal,
        j = natal && natal[i],
        fecho = j && (natal.length - 1) * PISCA_GAP + FECHO_EM + j[1];
      // o que entra no class (e no style) do botão: nada, a piscada simples ou o pisca-pisca de natal
      const piscada = () => {
        if (anim.tocouOk) return '';
        if (j) {
          if (dt >= fecho + FECHO_MS) return '';
          return ` pisca natal${i % 2 ? ' b' : ''}" style="animation-delay:${Math.round(esp + j[0] - dt)}ms,${Math.round(fecho - dt)}ms`;
        }
        if (dt >= esp + PISCA_MS) return '';
        return ` pisca" style="animation-delay:${esp - dt}ms`;
      };
      const pi = piscada();
      return `<button class="ico ok${pi}" data-settle="${t.from}|${t.to}|${t.cents}" title="${diz('quitar')}">${diz('✔ paguei')}</button>`;
    };
    const valor = (t) =>
      `${CIFRA}<a class="link num" style="color:inherit" title="${diz('copiar valor')}" data-copy-value="${reais(t.cents)}" role="button" tabindex="0">${reais(t.cents)}</a>`;
    // quem recebe também age: dá baixa no que recebeu por fora, e o cartão do recebi perdoa dívida pequena
    // (vira pagamento com o carimbo PERDOADO). O cobrar pisca como o ✔ paguei, linha atrás da linha;
    // depois da piscada o recebi brota de trás dele sem piscar, como o copiar pix sai de trás do ✔
    const piscaCobra = (i) => {
      const esp = i * PISCA_GAP,
        dt = anim.mine ? Date.now() - anim.mine : Infinity;
      return anim.tocouOk || dt >= esp + COBRA_MS ? '' : ` pisca" style="animation-delay:${esp - dt}ms`;
    };
    const brotaRecebe = (i) => {
      const esp = i * PISCA_GAP + COBRA_MS,
        dt = anim.mine ? Date.now() - anim.mine : Infinity;
      return anim.tocouOk || dt >= esp + BROTA_MS ? '' : ` brota" style="animation-delay:${esp - dt}ms`;
    };
    const botoesRecebe = (t, i) =>
      `<button class="ico${brotaRecebe(i)}" data-recebi="${t.from}|${t.to}|${t.cents}" title="${diz('marcar como recebido')}">${diz('💰 recebi')}</button>`;
    // os botões dizem o que fazem ("paguei", "copiar pix"): balão explicando ícone é recado solto, e a pessoa pula
    const quem =
      bal > 0
        ? recebe.map((t, i) =>
            linha(
              `<span class="n">${nomeHtml(t.from)}</span><span class="dupla"><button class="ico cobra${piscaCobra(i)}" data-cobra="${t.from}|${t.cents}" title="${diz('cobrar no zap')}">${WA_SVG} ${diz('cobrar')}</button>${botoesRecebe(t, i)}</span>`,
              valorHtml(t.cents),
              'sub',
            ),
          )
        : meus.map((t, i) =>
            linha(
              `<span class="n">${nomeHtml(t.to)}</span><span class="dupla">${botaoPaguei(t, i)}${botaoCopiarPix(t)}</span>`,
              valor(t),
              'sub',
            ),
          );
    // quite vira um recado só: o subtítulo lá em cima já diz que você não deve nada. Com a turma
    // ainda devendo, o recado leva o nome: quite é a pessoa, não o evento
    // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
    $('#mineRows').innerHTML =
      (bal === 0
        ? `<div class="empty vazio quite" style="${neonEstilo()}">${acerto.length ? diz`${nomeHtml(me)}, tudo quite!` : diz('tudo quite!')} 💅${queima()}</div>`
        : linha(bal > 0 ? diz('me devem') : diz('eu devo'), valorHtml(bal), bal > 0 ? 'pos' : 'neg')) +
      quem.join('') +
      (temAviso() ? botaoAviso(bal > 0) : '');
    neonAnda();
  }
  // o neon do quite: o tubo acende engasgando quando Minha conta pega a vez (ou quando a caixa cai, na passagem pro
  // quite) e, aceso, falha de tempos em tempos, sorteando o jeito e a hora. A luz é um relógio só, fora da caixa: o
  // sync refaz a caixa e ela segue de onde estava. Cada ponto é [quando, de 0 a 1; luz do tubo; luz do letreiro, que
  // sem ela é a do tubo]. Acima de 1 é o estalo, que clareia e espalha o brilho
  // o trecho queimado vai e volta pelo tubo duas vezes e para (o vaivem do style.css, 16 s cada ida): pintar o tubo a
  // cada quadro a noite toda ocupava metade da thread principal com a nota parada (#434). O atraso negativo conta desde
  // que a caixa apareceu, pra caixa refeita a cada sync seguir de onde estava, e parada continuar parada
  const queima = () => {
    neon.desde ||= Date.now();
    const atraso = Date.now() - neon.desde;
    return `<svg class="queima" aria-hidden="true">${['sombra', 'vidro', 'ponta']
      .map(
        (c) =>
          `<rect class="q-${c}" width="100%" height="100%" rx="3" pathLength="100" style="animation-delay:-${atraso}ms"/>`,
      )
      .join('')}</svg>`;
  };
  const ACENDE_MS = 1900,
    CAI_MS = 400, // a caixa caindo na passagem pro quite (o vira do style.css): acende depois que pousa
    FALHA_MIN = 4000,
    FALHA_MAX = 16000;
  /** a curva em texto, "quando tubo [letreiro]" separados por vírgula @param {string} txt @returns {number[][]} */
  const curva = (txt) => txt.split(',').map((p) => p.trim().split(' ').map(Number));
  const ACENDE = curva('0 0, .08 0, .09 .7, .11 0, .3 0, .31 .45, .33 .9, .35 .1, .48 .1, .5 1, .54 .6, .56 1, 1 1');
  const sorte = (/** @type {number} */ a, /** @type {number} */ b) => a + Math.random() * (b - a);
  /** @type {(() => { pts: number[][], ms: number })[]} */
  const FALHAS = [
    // apagão: some de vez por um tempo e volta aos trancos
    () => {
      const z = sorte(0.35, 0.55),
        d = (/** @type {number} */ x) => (z + x).toFixed(3);
      return {
        ms: sorte(2200, 3400),
        pts: curva(
          `0 1, .03 .1, .05 .6, .07 0, ${d(0)} 0, ${d(0.04)} .5, ${d(0.06)} 0, ${d(0.16)} 0, ${d(0.18)} .8, ${d(0.21)} .2, ${d(0.27)} 1, 1 1`,
        ),
      };
    },
    // estalo: sobrecarga, cai pra meia-luz e volta zumbindo
    () => ({
      ms: sorte(1800, 2600),
      pts: curva('0 1, .03 2.4, .06 1.7, .09 2.2, .13 .12, .4 .35, .55 .25, .7 .6, .8 .5, 1 1'),
    }),
    // só o letreiro apaga, o tubo segura
    () => ({
      ms: sorte(900, 1800),
      pts: curva('0 1 1, .05 1 0, .1 1 .7, .14 1 0, .75 1 0, .8 1 .6, .84 1 .1, .9 1 1, 1 1 1'),
    }),
    // só o tubo apaga, o letreiro segura
    () => ({
      ms: sorte(900, 1800),
      pts: curva('0 1 1, .05 0 1, .1 .7 1, .14 0 1, .7 0 1, .76 .8 1, .8 .15 1, .9 1 1, 1 1 1'),
    }),
    // engasgo: duas a quatro piscadas, cada uma num fundo e numa volta diferente (vale dois no sorteio)
    ...Array(2).fill(() => {
      const pts = [[0, 1]];
      let o = 0;
      for (let i = 2 + Math.floor(sorte(0, 3)); i > 0; i--) {
        o += sorte(0.08, 0.25);
        pts.push([Math.min(o, 0.9), sorte(0, 0.45)]);
        o += sorte(0.04, 0.12);
        pts.push([Math.min(o, 0.95), sorte(0.6, 1)]);
      }
      pts.push([1, 1]);
      return { ms: sorte(450, 900), pts };
    }),
  ];
  /** a luz no ponto f da curva: [tubo, letreiro] @param {number[][]} pts @param {number} f @returns {[number, number]} */
  const luzEm = (pts, f) => {
    const k = pts.findIndex((p) => p[0] >= f) || 1, // f fica abaixo de 1: sempre acha
      [o0, a0, b0 = a0] = pts[k - 1],
      [o1, a1, b1 = a1] = pts[k],
      x = o1 > o0 ? (f - o0) / (o1 - o0) : 1;
    return [a0 + (a1 - a0) * x, b0 + (b1 - b0) * x];
  };
  const neon = { quadro: 0, espera: 0, desde: 0 }; // desde: quando a caixa do quite apareceu (o trecho queimado)
  /** a luz agora e quando olhar de novo (Infinity: só no próximo render) @param {number} t */
  function luzNeon(t) {
    if (semMovimento()) return { l: [1, 1], prox: Infinity };
    // Minha conta ainda não chegou na tela: o tubo espera apagado
    if (anim.mine <= 0) return { l: [0, 0], prox: Infinity };
    const a = Math.max(anim.mine, virou.em + CAI_MS);
    if (t < a) return { l: [0, 0], prox: a };
    if (t < a + ACENDE_MS) return { l: luzEm(ACENDE, (t - a) / ACENDE_MS), prox: t };
    const f = anim.falha;
    if (f && t < f.t0 + f.ms) return { l: luzEm(f.pts, (t - f.t0) / f.ms), prox: t };
    if (!anim.falhaEm || f) {
      anim.falha = null;
      anim.falhaEm = Math.max(t, a + ACENDE_MS) + sorte(FALHA_MIN, FALHA_MAX);
    }
    if (t < anim.falhaEm) return { l: [1, 1], prox: anim.falhaEm };
    anim.falha = { ...FALHAS[Math.floor(Math.random() * FALHAS.length)](), t0: t };
    return luzNeon(t);
  }
  const neonEstilo = () => {
    const [l, lt] = luzNeon(Date.now()).l;
    return `--luz:${l};--luzT:${lt}`;
  };
  /** um quadro do neon: pinta a caixa de agora e marca o próximo. Sem caixa (a conta não está quite), para */
  function neonAnda() {
    cancelAnimationFrame(neon.quadro);
    clearTimeout(neon.espera);
    const el = /** @type {HTMLElement | null} */ (document.querySelector('#mineRows .vazio.quite'));
    if (!el) {
      neon.desde = 0; // saiu do quite: o próximo quite começa o vaivém de novo
      return;
    }
    const t = Date.now(),
      { l, prox } = luzNeon(t);
    el.style.setProperty('--luz', String(l[0]));
    el.style.setProperty('--luzT', String(l[1]));
    if (prox === Infinity) return;
    if (prox <= t) neon.quadro = requestAnimationFrame(neonAnda);
    else neon.espera = setTimeout(neonAnda, prox - t);
  }
  /** o 🔔 no pé de Minha conta, pra quem ainda não ligou: ligado, some (quem quiser desligar desliga nas
   *  notificações do próprio navegador). Avisa o gasto novo com a pessoa e o pagamento pra ela; o convite fala
   *  do que mais importa pra ela agora: quem recebe quer saber quando pagarem
   *  @param {boolean} recebe */
  const botaoAviso = (recebe) => {
    if (avisoLigado()) return '';
    if (jaDisseSim()) {
      setTimeout(() => tocaAviso(true)); // fora do render: o liga sozinho grava e renderiza de novo
      return '';
    }
    return `<div class="aviso"><button class="ico" data-aviso title="${diz('avisar no celular')}">${recebe ? diz('🔔 me avisa quando pagarem') : diz('🔔 me avisa dos gastos comigo')}</button></div>`;
  };
  /** Minha conta pega a vez assim que chega na tela, sem esperar a chave do pix (senão o
   *  Falta pagar tomava a frente). A fila só segura o começo das piscadas: quem vem depois
   *  não espera elas acabarem, e sem linha nenhuma não há o que segurar */
  /** @param {Transfer[]} meus @param {number} [recebe] quantas linhas de quem me deve: piscam sem natal */
  function agendaMinha(meus, recebe = 0) {
    if (!anim.naTela.mine || anim.mine) return;
    // o pisca-pisca de natal é presente de quem deve pra dois ou mais: sempre na
    // primeira vez que a pessoa vê a própria conta assim, depois cara ou coroa
    const vistos = room().lightsSeen,
      ja = Array.isArray(vistos) && vistos.includes(me);
    anim.natal =
      meus.length >= 2 && (!ja || Math.random() < 0.5)
        ? meus.map(() => [Math.random() * NATAL_JIT, Math.random() * FECHO_JIT])
        : null;
    if (anim.natal && !ja)
      mexe(roomKey(groupId), (o) => {
        o.lightsSeen = [...(Array.isArray(o.lightsSeen) ? o.lightsSeen : []), me];
      });
    const n = meus.length || recebe;
    const fim = !n
      ? ACENDE_MS // quite: o neon acendendo
      : (n - 1) * PISCA_GAP +
        (!meus.length ? COBRA_MS + BROTA_MS : anim.natal ? FECHO_EM + FECHO_JIT + FECHO_MS : PISCA_MS);
    anim.mine = agenda(n ? (n - 1) * PISCA_GAP + PISCA_LEAD : 0, fim);
  }
  /** o select de quem pagou e os chips de quem divide, guardando o que a pessoa já marcou */
  function renderForm() {
    const payerSel = $('#payer'),
      prevPayer = payerSel.value || me;
    // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
    payerSel.innerHTML = state.people
      .map((p) => `<option value="${p.id}">${diz`${esc(p.name)} pagou`}</option>`)
      .join('');
    if (state.people.some((p) => p.id === prevPayer)) payerSel.value = prevPayer;
    carregaFoto();
    const prev = inputs('#splitChips input[type=checkbox]');
    const known = new Set(prev.map((i) => i.value)),
      checked = new Set(prev.filter((i) => i.checked).map((i) => i.value));
    const chips = state.people
      .map((p) => {
        const on = !known.has(p.id) || checked.has(p.id);
        return `<label class="chip ${on ? 'on' : ''}"><input type="checkbox" value="${p.id}" ${on ? 'checked' : ''}>${esc(p.name)}</label>`;
      })
      .join('');
    // a casinha do "+ pessoa" aberta fica onde está (com o que foi digitado e o teclado): o sync redesenha
    // a nota toda hora, e só os chips de antes dela se refazem
    const box = $('#splitChips'),
      casa = document.getElementById('novaPessoa');
    if (casa && casa.parentElement === box) {
      for (const el of [...box.children]) if (el !== casa) el.remove();
      // eslint-disable-next-line no-unsanitized/method -- html do app; o que vem do banco passou por esc()
      casa.insertAdjacentHTML('beforebegin', chips);
    } else {
      // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
      box.innerHTML =
        chips +
        `<button type="button" class="chip mais" data-mais-pessoa>${diz('+ pessoa')}</button>` +
        (state.people.length >= TODOS_DESDE
          ? `<button type="button" class="chip mais" data-todos>${diz('desmarcar todos')}</button>`
          : '');
    }
    updateHint();
  }
  /** o Uber de dois num rolê de dez: um toque desmarca todo mundo, e aí é só marcar quem foi. Com alguém de fora, marca
   *  todos de volta (o updateHint é que troca o nome do botão) */
  function trocaTodos() {
    const chips = inputs('#splitChips input[type=checkbox]'),
      marca = !chips.every((c) => c.checked);
    for (const c of chips) {
      c.checked = marca;
      c.closest('.chip').classList.toggle('on', marca);
    }
    updateHint();
  }
  /** faltou alguém no gasto: o "+ pessoa" do fim dos chips vira uma casinha ali mesmo, e quem entra
   *  nasce no evento já marcada no gasto (é gente que o renderForm ainda não conhecia). Era no anotar
   *  que se procurava; o Quem vai? ficava escondido atrás do próprio nome (#389)
   *  @param {HTMLElement} b */
  function abreNovaPessoa(b) {
    const casa = document.createElement('input');
    casa.id = 'novaPessoa';
    casa.className = 'chip nova';
    casa.placeholder = 'nome';
    casa.maxLength = 30;
    casa.autocomplete = 'off';
    casa.enterKeyHint = 'done';
    casa.setAttribute('aria-label', diz('nome (ex: Zé)'));
    b.replaceWith(casa);
    casa.focus();
    let feito = false;
    // fecha a casinha: o renderForm põe o "+ pessoa" de volta
    const fecha = () => {
      feito = true;
      casa.remove();
      renderForm();
    };
    /** @param {boolean} saiu saiu da casinha: nome repetido não segura ninguém nela */
    const poe = (saiu) => {
      if (feito) return;
      const name = casa.value.replace(/\s+/g, ' ').trim();
      if (name && nomeExiste(name)) {
        toast(diz('Já tem alguém com esse nome. Põe o sobrenome?'));
        return saiu ? fecha() : casa.select();
      }
      if (!name) return fecha();
      feito = true;
      casa.remove();
      state.people.push({ id: uid(), name, at: Date.now() });
      commit();
    };
    casa.onkeydown = (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault(); // senão o enter anotava o gasto
        poe(false);
      } else if (ev.key === 'Escape') {
        ev.preventDefault(); // desiste do nome, sem fechar o anotar
        fecha();
      }
    };
    casa.onblur = () => poe(true);
  }
  /** Falta pagar: quem paga quem (as suas linhas circuladas) e as últimas quitações, carimbadas */
  function renderAcerto(hasMe, acerto, pays, nMeus) {
    const dtS = anim.settle ? Date.now() - anim.settle : Infinity;
    const desenha = dtS < DESENHA_MS + DESENHA_GAP + Math.max(0, nMeus - 1) * VOLTA_GAP;
    let ordem = 0; // as suas linhas riscam uma atrás da outra, de cima pra baixo
    const deve = acerto
      .map((t) => {
        const meu = t.from === me,
          o = meu ? ordem++ : 0;
        return linha(
          `${nomeHtml(t.from)} → ${nomeHtml(t.to)}`,
          valorHtml(t.cents),
          meu ? 'mine' + (desenha ? ' risca' : '') : '',
          '',
          meu ? markStyle(t.from + t.to, markForte(me)) + (desenha ? `;--rd2:${o * VOLTA_GAP - dtS}ms` : '') : '',
          meu ? ` data-copy-value="${reais(t.cents)}" title="${diz('copiar valor')}"` : '',
        );
      })
      .join('');
    // todo mundo quite: o "tudo quite!" de Minha conta já disse, ficam só os carimbos
    // sozinho no evento, a caixa oferece as duas saídas: evento só meu serve pra controlar os meus gastos, e quem quer
    // rachar chama a turma dali mesmo (o gasto anotado antes de a turma entrar só dividiria comigo)
    const nada = state.expenses.length
      ? ''
      : hasMe && state.people.length === 1
        ? `<div class="empty vazio sozinho">${diz('nada anotado ainda.')}<br><b data-anota role="button" tabindex="0">${LAPIS_SVG} ${diz('anota o primeiro gasto')}</b><br><b data-chama role="button" tabindex="0">${CHAMA_SVG} ${diz('ou chama a turma pelo link')}</b></div>`
        : `<div class="empty vazio${hasMe ? ' anota' : ''}">${diz('nada anotado ainda.')}<br><b>${hasMe ? `${LAPIS_SVG} ${diz('toque aqui pra anotar o primeiro gasto.')}` : diz('diz aí em cima quem é você, e bora.')}</b></div>`;
    const pagos = pays
      .map((e) => {
        const st = stampStyle(e.id),
          cor = colorOf(e.payer);
        const quem = `<span class="n">${tagNovo(e)}${nomeHtml(e.payer)} → ${nomeHtml(e.among[0])}</span>`,
          mk = ehNovo(e) ? marcaStyle(e.id) : null;
        // três toques no carimbo desfazem o pagamento
        const desfaz = ` data-undo="${e.id}"`;
        // perdão é pagamento com outro carimbo; o "por" aparece quando quem perdoou não é quem recebe
        const [selo, quando] = e.forgiven ? [diz('PERDOADO'), diz('perdoado')] : [diz('PAGO'), diz('pago')];
        // quem marcou por outra pessoa fica só na dica do carimbo: uma linha embaixo tirava a nota do passo
        const dono = e.forgiven ? e.among[0] : e.payer;
        const por = autorNome(e) && !anotouQuem(e, dono) ? ` · ${diz`por ${esc(autorNome(e))}`}` : '';
        const carimbo = `<span class="stampbox"><span class="stamp"${desfaz} style="color:${cor};${st.css}" title="${diz`${quando} em ${DATA_DO_CARIMBO(e.at)}`}${por}">${selo}</span></span>`;
        return linha(
          quem + carimbo,
          valorHtml(centavos(e)),
          'paid' + st.cls + (mk ? ' nv' + mk.cls : ''),
          '',
          `--ri:${cor};${st.rd}${mk ? mk.css : ''}`,
        );
      })
      .join('');
    // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
    $('#settle').innerHTML = (deve || nada) + pagos;
  }
  // os formatadores são feitos uma vez: o toLocaleDateString com opções monta um a cada chamada, e com muitos itens
  // isso travava o toque que abre e fecha a lista (e a nota a cada sync)
  // o banco aceita qualquer número na hora, e o format lança RangeError fora das datas válidas: aí sai vazio
  /** @param {Intl.DateTimeFormatOptions} [opcoes] @returns {(t: number) => string} */
  const formatador = (opcoes) => {
    const f = new Intl.DateTimeFormat(LOCALE, opcoes);
    return (t) => {
      try {
        return f.format(t);
      } catch {
        return '';
      }
    };
  };
  const DIA_DA_LISTA = formatador({ weekday: 'long', day: '2-digit', month: '2-digit' });
  const DATA_DO_CARIMBO = formatador();
  const DIA_DO_APAGADO = formatador({ day: '2-digit', month: '2-digit' });
  /** " · minha parte 34,00" no item que divido igual com alguém; nas partes diferentes o meu valor já está escrito
   *  @param {Expense} e */
  const minhaParte = (e) =>
    e.among.length > 1 && e.among.includes(me) && ehIgual(e)
      ? ` · ${diz`minha parte ${reais(shareOf(e, e.among)[me])}`}`
      : '';
  /** a lista dos itens, do mais novo pro mais velho, separada por dia quando tem mais de um */
  function renderItens() {
    const items = state.expenses.filter((e) => e.kind !== 'payment');
    const all = [...items].reverse(),
      list = showAll ? all : all.slice(0, 10);
    const dayOf = (e) => DIA_DA_LISTA(e.at);
    const days = new Set(all.map(dayOf));
    let lastDay = null;
    // editar troca o item por outro: o que saiu fica no `gone` com `to`, e vale a última edição
    const editou = new Map(state.gone.filter((g) => g.to).map((g) => [g.to, g]));
    // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
    $('#expenses').innerHTML =
      list
        .map((e) => {
          let head = '';
          if (days.size > 1) {
            const d = dayOf(e);
            if (d !== lastDay) {
              head = `<div class="day">${esc(d)}</div>`;
              lastDay = d;
            }
          }
          const g = editou.get(e.id);
          // o que era antes: só o que mudou, descrição e/ou valor
          const era = g
            ? [g.desc !== e.desc ? esc(g.desc) : '', centavos(g) !== centavos(e) ? reais(centavos(g)) : '']
                .filter(Boolean)
                .join(diz(' de '))
            : '';
          // qualquer um edita, mas o item continua de quem anotou: a linha diz as duas coisas
          // (o "anotado por" sai quando quem anotou é quem pagou ou quem editou)
          const editor = g ? autorNome(g) : '';
          const anotou =
            autorNome(e) && !anotouQuem(e, e.payer) && !(g && editor === autorNome(e))
              ? ` · ${diz`anotado por ${autorHtml(e)}`}`
              : '';
          const mexeu = g
            ? ` · ${editor ? diz`editado por ${autorHtml(g)}` : diz('editado')}${era ? ` · ${diz`era ${era}`}` : ''}`
            : '';
          const by = anotou || mexeu ? `<span class="by">${anotou}${mexeu}</span>` : '';
          // excluir continua só de quem anotou
          const meu = e.byId || e.by ? anotouQuem(e, me) : !!me && e.payer === me;
          const tag = tagNovo(e) || tagMudou(g);
          const botoes =
            (me
              ? `<button class="edita" data-edit-expense="${e.id}" title="${diz('editar')}">${diz('editar')}</button>`
              : '') +
            (meu
              ? `<button class="danger" data-del-expense="${e.id}" title="${diz('Excluir')}" aria-label="${diz`excluir o gasto ${esc(e.desc)}`}">✕</button>`
              : '');
          return (
            head +
            `<div class="item ${openItems.has(e.id) ? 'open' : ''}" data-item="${e.id}">` +
            linha(
              `${tag}${esc(e.desc)}`,
              reais(centavos(e)),
              tag ? 'nv' : '',
              '',
              tag ? `--ri:${colorOf(e.payer)}` : '',
            ) +
            `<div class="small"><span>${diz`${nomeHtml(e.payer)} pagou`} · ${howText(e, nomeHtml, true)}${minhaParte(e)}${by}</span>${botoes}</div></div>`
          );
        })
        .join('') || `<div class="empty">${diz('nada anotado ainda')}</div>`;
    const tg = $('#toggleAll');
    tg.classList.toggle('hidden', all.length <= 10);
    // os apagados ficam recolhidos no fim: a lista não se enche de risco, e "cadê a janta?" está a um toque.
    // A edição que perdeu pra outra feita ao mesmo tempo fica junto, dizendo de quem era e qual valeu
    const gone = state.gone.filter((g) => !g.to).reverse();
    const sobrescritas = gone.filter((g) => g.lostTo).length,
      apagados = gone.length - sobrescritas;
    const dia = DIA_DO_APAGADO;
    const quem = (g) => (autorNome(g) ? autorHtml(g) : diz('alguém'));
    /** @param {Gone} g */
    const porQue = (g) => {
      if (!g.lostTo) return autorNome(g) ? diz`apagado por ${autorHtml(g)}` : diz('apagado');
      const ganhou = state.gone.find((x) => x.to === g.lostTo);
      if (!ganhou) return diz`${quem(g)} editou junto com outra pessoa; valeu a outra`;
      if (autorNome(g) === autorNome(ganhou)) return diz`${quem(g)} editou duas vezes junto; valeu a outra`;
      return diz`${quem(g)} e ${quem(ganhou)} editaram junto; valeu a de ${quem(ganhou)}`;
    };
    const resumo = [
      !apagados ? '' : apagados === 1 ? diz('1 item apagado') : diz`${apagados} itens apagados`,
      !sobrescritas ? '' : sobrescritas === 1 ? diz('1 edição sobrescrita') : diz`${sobrescritas} edições sobrescritas`,
    ]
      .filter(Boolean)
      .join(' · ');
    // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
    $('#gone').innerHTML = gone.length
      ? `<div class="c small"><a class="link" id="goneToggle" role="button" tabindex="0">${showGone ? '▾' : '▸'} ${resumo}</a></div>` +
        (showGone
          ? gone
              .map(
                (g) =>
                  `<div class="item apagado" data-gone="${g.id}">` +
                  linha(esc(g.desc), reais(centavos(g))) +
                  `<div class="small"><span>${porQue(g)} · ${dia(g.goneAt)}</span></div></div>`,
              )
              .join('')
          : '')
      : '';
    if (gone.length)
      $('#goneToggle').onclick = () => {
        showGone = !showGone;
        render();
      };
    tg.textContent = showAll ? diz('ver menos') : diz`ver todos os ${all.length} itens`;
    if (itemsOpen) anim.viuItens = true;
    const um = all.length === 1;
    $('#itemsCount').textContent = anim.viuItens
      ? um
        ? diz('1 item')
        : diz`${all.length} itens`
      : um
        ? diz('ver 1 item')
        : diz`ver os ${all.length} itens`;
    const ih = $('#itemsHead');
    ih.classList.toggle('aberto', itemsOpen);
    ih.setAttribute('aria-expanded', String(itemsOpen));
    $('#itemsCaret').classList.toggle('aberto', itemsOpen);
    // a linha é o mesmo elemento em todo render: o atraso é marcado uma vez só, senão
    // mexer nele reiniciaria a animação. Abriu no meio do convite, ele para ali
    if (itemsOpen) ih.classList.remove('pisca', 'suave');
    else if (anim.itens > 0 && !ih.dataset.pisca) {
      ih.dataset.pisca = '1';
      ih.style.setProperty('--ad', `${anim.itens - Date.now()}ms`);
      ih.classList.add(anim.suave ? 'suave' : 'pisca');
    }
    $('#itemsBody').classList.toggle('hidden', !itemsOpen);
    $('#total').innerHTML = valorHtml(items.reduce((a, e) => a + centavos(e), 0));
  }

  // a foto da conta, de referência: a pessoa tira a foto pela câmera no canto do título do anotar, e ela fica ali em
  // miniatura, que amplia no toque, enquanto digita os itens. Vai pro
  // banco (fotos/<evento>), um JPEG em texto de até ~400 mil caracteres: o evento todo vê, e o `rooms` não engorda
  const FOTO_LADO = 1400; // o maior lado, em pixels: dá pra ler a conta e a foto continua leve
  const FOTO_MAX = 400000; // o mesmo teto do .validate de fotos/$room
  const CAMERA =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h3l1.6-2.2h5.8L16.5 7h3A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5Z"/><circle cx="12" cy="13.2" r="3.6"/></svg>';
  /** a foto do evento aberto: undefined ainda não perguntei ao banco, null não tem @type {{ id: string, url: string | null } | undefined} */
  let fotoDaConta;
  /** a foto vira JPEG pequeno: encolhe e baixa a qualidade até caber no teto @param {File} arq @returns {Promise<string>} */
  async function encolheFoto(arq) {
    const img = await createImageBitmap(arq);
    for (const [lado, q] of [
      [FOTO_LADO, 0.7],
      [FOTO_LADO, 0.5],
      [1000, 0.5],
      [700, 0.5],
    ]) {
      const k = Math.min(1, lado / Math.max(img.width, img.height)),
        c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', q);
      if (url.length <= FOTO_MAX) return url;
    }
    throw new Error('foto grande demais');
  }
  /** o canto do título do anotar: a câmera de tirar a foto, ou a miniatura dela, que amplia */
  function desenhaFoto() {
    const box = $('#fotoConta');
    if (!box) return;
    box.classList.toggle('hidden', !temMesa());
    const url = fotoDaConta && fotoDaConta.id === groupId ? fotoDaConta.url : null;
    box.classList.toggle('tem', !!url);
    // o mesmo desenho não se refaz a cada sync: refazer devolveria a conta rolada pro começo
    if (box.dataset.url !== undefined && box.dataset.url === (url || '')) return;
    box.dataset.url = url || '';
    // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
    box.innerHTML = url
      ? `<button type="button" class="fotoMini" id="fotoVer" aria-label="ampliar a foto da conta"><img src="${url}" alt=""></button>`
      : `<button type="button" class="ico amb fotoCam" id="fotoTira" aria-label="tirar a foto da conta">${CAMERA}</button>`;
  }
  /** pergunta ao banco se o evento já tem foto, e desenha */
  async function carregaFoto() {
    if (!groupId || !temMesa()) return;
    const id = groupId;
    if (!fotoDaConta || fotoDaConta.id !== id) {
      fotoDaConta = undefined;
      desenhaFoto();
      try {
        const r = await noBanco(`${DB}/fotos/${id}.json`, { cache: 'no-store' });
        const v = r.ok ? await r.json() : null;
        fotoDaConta = {
          id,
          url: typeof v === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null,
        };
      } catch {
        return;
      }
    }
    desenhaFoto();
  }
  /** abre a câmera (ou a galeria), encolhe e sobe a foto @type {() => void} */
  function tiraFoto() {
    const id = groupId,
      inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = async () => {
      const arq = inp.files && inp.files[0];
      if (!arq || !id) return;
      try {
        const url = await encolheFoto(arq);
        const r = await noBanco(`${DB}/fotos/${id}.json`, { method: 'PUT', body: JSON.stringify(url) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        fotoDaConta = { id, url };
        desenhaFoto();
        // trocou pela ampliada: ela mostra a nova
        const grande = $('.fotoGrande img');
        if (grande instanceof HTMLImageElement) grande.src = url;
      } catch {
        toast('Não consegui guardar a foto');
      }
    };
    inp.click();
  }
  /** a foto inteira, num cartão por cima do anotar, com o trocar pra quando saiu torta ou cortada */
  function verFoto() {
    const url = fotoDaConta && fotoDaConta.url;
    if (!url) return;
    overlay(
      `<h2>Foto da conta</h2><div class="fotoGrande"><img src="${url}" alt="foto da conta"></div><div class="c voltar fotoGrandeBotoes"><button type="button" class="ico amb" id="fotoTroca">trocar a foto</button><button id="fotoGrandeVoltar" class="ghost">${diz('voltar')}</button></div>`,
    );
  }
  // #endregion
  // #region o anotar
  // ---------- o anotar (o formulário de gasto) ----------
  const customShares = () => {
    const o = {};
    for (const i of inputs('#sharesBox input[data-share]')) o[i.dataset.share] = lerCentavos(i.value) || 0;
    return o;
  };
  const totalDigitado = () => lerCentavos($('#amount').value) || 0;
  /** o jeito de dividir são duas abas: "igual" (os chips de quem divide) e "partes
   *  diferentes" (uma linha por pessoa, com o ✔ de quem entra e o valor dela). A lista
   *  é uma só: nas partes diferentes os chips somem, e marcar a linha marca o chip */
  function updateHint() {
    const among = inputs('#splitChips input:checked').map((i) => i.value);
    const payer = $('#payer').value;
    const h = $('#splitHint');
    const custom = splitMode === 'custom';
    const todos = $('#splitChips [data-todos]');
    if (todos) todos.textContent = among.length === state.people.length ? diz('desmarcar todos') : diz('marcar todos');
    for (const b of inputs('#splitSeg button')) {
      const on = b.dataset.modo === splitMode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    }
    $('#splitSeg').classList.toggle('direita', custom);
    $('#splitChips').classList.toggle('hidden', custom);
    $('#sharesBox').classList.toggle('hidden', !custom);
    $('#falta').classList.toggle('hidden', !custom);
    if (custom) {
      // as linhas só se refazem quando muda quem aparece nelas: todo sync passa por aqui, e
      // refazer a cada um tirava o campo (e o teclado) de quem estava digitando a parte
      const box = $('#sharesBox'),
        k = JSON.stringify(state.people.map((p) => [p.id, p.name, among.includes(p.id)]));
      if (box.dataset.k !== k) {
        box.dataset.k = k;
        const prev = customShares();
        // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
        box.innerHTML = state.people
          .map((p) => {
            const on = among.includes(p.id);
            return (
              `<div class="row lin${on ? '' : ' off'}"><label class="ck"><input type="checkbox" data-quem="${p.id}" ${on ? 'checked' : ''} aria-label="${diz`${esc(p.name)} divide`}"></label><span class="l">${nomeHtml(p.id)}</span><span class="d"></span>` +
              (on
                ? `<button type="button" class="resto" data-resto="${p.id}">${diz('o resto')}</button><input type="text" inputmode="numeric" autocomplete="off" placeholder="${diz('0,00')}" data-share="${p.id}" value="${prev[p.id] ? reais(prev[p.id]) : ''}">`
                : `<span class="fora">${diz('fora')}</span>`) +
              '</div>'
            );
          })
          .join('');
      }
      // a frase fica nas duas abas, pra nada sumir do nada quando se troca
      // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
      h.innerHTML = !among.length ? diz('Quem divide esse?') : diz('Dividido <u>em partes diferentes</u>.');
      atualizaFalta();
      return;
    }
    $('#expenseForm button.big').disabled = false;
    // com o valor digitado, a frase já diz quanto fica pra cada um: quem digitou 90 pra uma
    // pizza de R$ 90 vê o "R$ 0,30 cada" antes de anotar, e não depois
    const total = totalDigitado();
    if (!among.length) h.textContent = diz('Quem divide esse?');
    else if (!among.includes(payer)) {
      const quem = among.map(nameOf).join(', '),
        quanto = total > 0 ? quinhao(total, among) : diz('o valor todo');
      h.textContent =
        among.length === 1
          ? diz`Empréstimo: ${quem} deve ${quanto} a ${nameOf(payer)}.`
          : diz`Empréstimo: ${quem} devem ${quanto} a ${nameOf(payer)}.`;
    }
    // a frase fica em cima das abas e só conta como está dividido: quem troca são as abas
    else
      // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
      h.innerHTML =
        among.length === 1
          ? diz`Gasto só de <u>${esc(nameOf(among[0]))}</u>.`
          : diz`<u>÷${among.length}</u>, <u>igual</u> pra todo mundo.`;
  }
  /** quanto fica pra cada um: "R$ 30,00 cada", ou "R$ 33,34 e R$ 33,33" quando sobra centavo
   *  @param {number} total em centavos @param {string[]} ids */
  function quinhao(total, ids) {
    const [maior, menor] = [...new Set(Object.values(shares(total, ids)))];
    if (menor !== undefined) return diz`${comSifrao(maior)} e ${comSifrao(menor)}`;
    return ids.length === 1 ? comSifrao(maior) : diz`${comSifrao(maior)} cada`;
  }
  /** trocar de aba sem tranco: a área de baixo muda de altura devagar (o papel, centrado,
   *  cresce pros dois lados junto) e o que entra aparece deslizando de leve */
  function trocaAba(modo) {
    const area = $('#splitArea'),
      antes = area.offsetHeight;
    splitMode = modo;
    updateHint();
    if (semMovimento()) return;
    const depois = area.offsetHeight,
      curva = 'cubic-bezier(.3,.9,.4,1)';
    area.animate(
      [
        { height: antes + 'px', overflow: 'hidden' },
        { height: depois + 'px', overflow: 'hidden' },
      ],
      { duration: 300, easing: curva },
    );
    const entra = [...area.children].filter((e) => !e.classList.contains('hidden'));
    for (const e of entra)
      e.animate(
        [
          { opacity: 0, transform: 'translateY(-6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 260, delay: 60, easing: 'ease-out', fill: 'backwards' },
      );
  }
  /** quanto falta (ou sobra) pras partes fecharem o total, em destaque em cima do botão,
   *  que só libera quando fecha. Só mexe no recado e nos "o resto": refazer as linhas
   *  apagaria o campo em que a pessoa está digitando */
  function atualizaFalta() {
    if (splitMode !== 'custom') return;
    const total = totalDigitado(),
      sh = customShares();
    const resta = total - Object.values(sh).reduce((a, b) => a + b, 0);
    const vazios = inputs('#sharesBox input[data-share]').filter((i) => !lerCentavos(i.value));
    const f = $('#falta');
    f.className = 'falta ' + (!total ? 'neutro' : resta === 0 ? 'ok' : 'erro');
    const dividirResto =
      vazios.length > 1
        ? `<a class="link" id="restoIgual" role="button" tabindex="0">${diz('dividir o resto igual')}</a>`
        : '';
    // eslint-disable-next-line no-unsanitized/property -- só frase do app e valor
    f.innerHTML = !total
      ? diz('põe o valor lá em cima primeiro.')
      : resta === 0
        ? diz`✔ fechou ${comSifrao(total)}.`
        : resta > 0
          ? `${diz`faltam <b>${comSifrao(resta)}</b> pra fechar ${comSifrao(total)}.`}${dividirResto}`
          : diz`sobram <b>${comSifrao(-resta)}</b> além de ${comSifrao(total)}.`;
    for (const b of inputs('#sharesBox [data-resto]'))
      b.classList.toggle('hidden', resta <= 0 || sh[b.dataset.resto] > 0);
    // o campo tem a largura do número: os pontinhos da linha correm até perto do valor
    for (const i of inputs('#sharesBox input[data-share]')) {
      const n = Math.max(5, i.value.length) + 1;
      /* cabe a dezena (00,00) antes de crescer */ i.style.width = `calc(${n}ch + ${n}px + 8px)`;
    }
    $('#expenseForm button.big').disabled = !(total > 0 && resta === 0);
  }
  // o valor muda a frase de quanto fica pra cada um (e, nas partes diferentes, o quanto falta)
  $('#amount').addEventListener('input', updateHint);
  document.addEventListener('input', (ev) => {
    const tgt = /** @type {HTMLElement} */ (ev.target);
    if (tgt.matches('#sharesBox input[data-share]')) atualizaFalta();
  });

  // #endregion
  // #region cartões (overlays)
  // ---------- cartões (overlays) ----------
  let overlayCancel = null,
    overlaySticky = false,
    /** @type {HTMLElement | null} quem abriu o cartão: o foco volta pra ele */ overlayDeQuem = null;
  /** devolve o foco pra quem abriu, se ele ainda tá na página */
  const voltaFoco = (el) => {
    if (el && el.isConnected && typeof el.focus === 'function') el.focus({ preventScroll: true });
  };
  /** a tela acesa enquanto o QR tá aberto: tela que escurece, a câmera da turma não pega
   *  @type {WakeLockSentinel | null} */
  let telaAcesa = null;
  const acendeTela = () => {
    // navegador sem wakeLock (ou que recusa, como o de economia de bateria): a tela segue como sempre
    navigator.wakeLock?.request('screen').then(
      (t) => {
        // o cartão fechou antes de o pedido voltar: solta na hora
        if ($('#overlay').classList.contains('hidden') || !$('#overlayBox .qr')) t.release().catch(() => {});
        else telaAcesa = t;
      },
      () => {},
    );
  };
  const apagaTela = () => {
    telaAcesa?.release().catch(() => {});
    telaAcesa = null;
  };
  const overlay = (html, sticky = false) => {
    apagaTela();
    if (semCartao()) overlayDeQuem = /** @type {HTMLElement | null} */ (document.activeElement);
    overlayCancel = null;
    overlaySticky = sticky;
    const box = $('#overlayBox');
    // eslint-disable-next-line no-unsanitized/property -- o html de cada cartão é montado pelo app, com esc() no que vem do banco
    box.innerHTML = html;
    // o leitor de tela anuncia o cartão pelo título dele; sem título, fica o aria-label="cartão" do index.html
    const titulo = box.querySelector('h2');
    if (titulo) box.setAttribute('aria-labelledby', (titulo.id ||= 'overlayTitulo'));
    else box.removeAttribute('aria-labelledby');
    $('#overlay').classList.remove('hidden');
  };
  const closeOverlay = () => {
    desenhado = ''; // o que esperava o cartão fechar (o palpite, a ficha, o Sou Fulano) entra no próximo sync
    apagaTela();
    $('#overlay').classList.add('hidden');
    $('#overlay').classList.remove('ensina', 'canto', 'meio', 'cima');
    $('#app').classList.remove('fora');
    const de = overlayDeQuem;
    overlayDeQuem = null;
    voltaFoco(de);
  };
  /** toque fora ou Esc: fecha como o voltar, menos o cartão que pede uma escolha */
  const fechaPorFora = () => {
    if (overlaySticky) return;
    const c = overlayCancel;
    overlayCancel = null;
    closeOverlay();
    if (c) c();
  };
  $('#overlay').addEventListener('click', (ev) => {
    if (ev.target.id === 'overlay') fechaPorFora();
  });
  // o voltar do Android/navegador fecha a tela dos eventos (o showGate com evento aberto) em vez de sair do app
  addEventListener('popstate', () => {
    if ($('#app').classList.contains('fora')) closeOverlay();
  });

  /** `perigo` pinta o botão de vermelho: o que não tem volta não pode parecer um voltar */
  function ask(title, desc, okLabel = diz('confirmar'), perigo = false) {
    return new Promise((res) => {
      overlay(
        `<h2>${title}</h2>${desc ? `<p class="muted recado">${desc}</p>` : ''}<button id="okBtn" class="big${perigo ? ' perigo' : ''}">${okLabel}</button><div class="c voltar"><button id="cancelBtn" class="ghost">${diz('voltar')}</button></div>`,
      );
      overlayCancel = () => res(false);
      $('#okBtn').onclick = () => {
        closeOverlay();
        res(true);
      };
      $('#okBtn').focus();
      $('#cancelBtn').onclick = () => {
        overlayCancel = null;
        closeOverlay();
        res(false);
      };
    });
  }
  /** `valida` barra o que não serve sem fechar o cartão: o recado e a caixa ficam vermelhos e dão um tranco pro lado */
  /** `carimbo` troca o recado por um carimbo em cima da caixa, na largura dela: a regra fica colada onde se digita */
  function askText(title, desc, placeholder, value = '', okLabel = diz('confirmar'), valida = null, carimbo = '') {
    return new Promise((res) => {
      const caixa = `<input id="askInput" placeholder="${esc(placeholder)}" value="${esc(value)}">`;
      overlay(
        `<h2>${title}</h2>${desc ? `<p class="muted recado" id="askDesc">${desc}</p>` : ''}<form id="askForm" autocomplete="off">${carimbo ? `<span class="carimbo" id="askDesc">${carimbo}</span>` : ''}${caixa}<button class="big">${okLabel}</button></form><div class="c voltar"><button id="cancelBtn" class="ghost">${diz('voltar')}</button></div>`,
      );
      overlayCancel = () => res(null);
      const erro = ['#askInput', '#askDesc'].map((q) => $(q)).filter(Boolean);
      $('#askInput').addEventListener('input', () => erro.forEach((e) => e.classList.remove('erro')));
      $('#askForm').onsubmit = (ev) => {
        ev.preventDefault();
        const v = $('#askInput').value;
        // errou de novo: tira e põe a classe pra batida recomeçar
        if (valida && !valida(v)) {
          erro.forEach((e) => {
            e.classList.remove('erro');
            void e.offsetWidth;
            e.classList.add('erro');
          });
          return $('#askInput').focus();
        }
        closeOverlay();
        res(v);
      };
      $('#cancelBtn').onclick = () => {
        closeOverlay();
        res(null);
      };
      $('#askInput').focus();
    });
  }
  function showCopy(title, text) {
    overlay(
      `<h2>${title}</h2><p class="muted recado">${diz('toque e segure pra copiar')}</p><code class="box">${esc(text)}</code><div class="c voltar"><button id="cancelBtn" class="ghost">${diz('fechar')}</button></div>`,
    );
    $('#cancelBtn').onclick = closeOverlay;
  }
  // "tô lisa" se digita sozinho no cartão do código, a tela de estreia — só na primeira
  // visita deste aparelho, e uma vez só. No cabeçalho do evento ele fica quieto: ali
  // a pessoa veio ver a conta, não o título.
  // É troca de textContent com setTimeout, não animação CSS: um clip-path animado
  // travava num navegador, e setTimeout não depende do relógio de animação.
  let tituloJaAnimou = false;
  /** @param {HTMLElement | null} el @param {(entrou: boolean, el: HTMLElement) => void} [ponto] o ponto final vira
   * um espaço do tamanho dele, e quem passou `ponto` desenha o que quiser ali (avisado quando entra e sai)
   * @param {() => Promise<void>} [intervalo] no "tô lisa!!!" o título espera isso acabar antes de seguir */
  function digitaTitulo(el, ponto, intervalo) {
    if (!el || tituloJaAnimou || visitas !== 1 || semMovimento()) return;
    tituloJaAnimou = true;
    document.fonts.ready.then(() => {
      if (!el.isConnected) return; // a tela pode ter trocado enquanto a fonte carregava
      // a cadência é de gente de verdade (medida de um vídeo de alguém digitando).
      // `d` é a espera *antes* daquele texto aparecer.
      const BASE = diz('tô lisa');
      const LETRAS = [150, 950, 265, 215, 185, 85, 200]; // uma por letra: tropeça no ô, embala no "lis"
      /** @type {{ t: string, d: number, pausa?: boolean }[]} */
      const passos = BASE.split('').map((_, i) => ({ t: BASE.slice(0, i + 1), d: LETRAS[i % LETRAS.length] }));
      passos.push({ t: BASE + '!', d: 765 }); // olha o que escreveu e crava um !
      passos.push({ t: BASE + '!!', d: 965 }, { t: BASE + '!!!', d: 165, pausa: true }); // volta pra pôr mais um, e emenda o terceiro
      passos.push({ t: BASE + '!!', d: 535 }, { t: BASE + '!', d: 135 }); // pensa melhor e apaga dois
      passos.push({ t: BASE + '!?', d: 700 }); // tenta o ? ... e olha
      passos.push({ t: BASE + '!', d: 885 }, { t: BASE, d: 135 }); // apaga o !? também
      passos.push({ t: BASE + (ponto ? '\u00a0' : '.'), d: 300 }, { t: BASE, d: 900 }); // acaba num ponto, que some pro título ficar igual ao resto
      el.textContent = '';
      el.classList.add('digitando');
      let i = 0;
      const passo = () => {
        if (!el.isConnected) return; // o cartão trocou: o título novo já nasce parado
        if (i >= passos.length) {
          el.classList.remove('digitando');
          return;
        }
        const tinha = el.textContent.length > BASE.length && !/[!?]$/.test(el.textContent);
        el.textContent = passos[i].t;
        const tem = el.textContent.length > BASE.length && !/[!?]$/.test(el.textContent);
        if (ponto && tinha !== tem) ponto(tem, el);
        const atraso = passos[i + 1]?.d ?? 90,
          pausa = passos[i].pausa && intervalo;
        i++;
        // uma coisa de cada vez: a estreia roda no meio do título, não por cima dele
        if (pausa) intervalo().then(() => setTimeout(passo, atraso));
        else setTimeout(passo, atraso);
      };
      setTimeout(passo, passos[0].d);
    });
  }
  /** quem chega pela primeira vez: fichas caindo atrás do cartão e uma comandinha que se anota
   * sozinha (Francisquinha paga, Teobaldo acerta, Beleleuson fica devendo). Ela espera o título chegar no "tô lisa!!!"
   * e o título espera ela acabar (`rodaComanda`). Roda uma vez por página: o cartão volta depois de
   * um código errado, e ela volta já parada no fim */
  let estreiaRodou = false;
  // a chuva copia o telão do BaianaSystem em Magnata, devagar: três camadas, atrás miúdas e lentas,
  // na frente grandes e rápidas. Quantas, tamanho em px, segundos pra cruzar a tela, opacidade
  /** @type {[number, [number, number], [number, number], number][]} */
  const CHUVA = [
    [18, [14, 24], [24.3, 31.4], 0.55],
    [20, [30, 46], [14.3, 18.5], 1],
    [6, [78, 120], [7.2, 10], 1],
  ];
  // a lateral da ficha que vira, em facetas (o style.css monta o anel)
  const FACETAS = Array.from({ length: 14 }, (_, k) => `<i style="--k:${k}"></i>`).join('');
  const CORES_CHUVA = ['', 'quite', 'ouro', 'deve']; // âmbar, rosa, dourada e vermelha
  /** as fichas da chuva, sempre as mesmas (sorteio de semente fixa): o preview não muda à toa */
  function fichasDaChuva() {
    // tela larga espalha as mesmas fichas e a chuva fica rala: mais delas no desktop, mas não o dobro
    // (88 fichas davam 45 quadros por segundo com a CPU 4x mais lenta; 78 e a sombra só na frente dão 59; #317)
    const mais = Math.min(1.75, Math.max(1, innerWidth / 600));
    let semente = 7;
    const r = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
    const entre = (/** @type {[number, number]} */ [a, b]) => a + r() * (b - a);
    return CHUVA.flatMap(([quantas, tam, seg, op], k) => {
      const n = Math.round(quantas * mais);
      return Array.from({ length: n }, (_, i) => {
        const s = Math.round(entre(tam)),
          t = entre(seg),
          x = ((i + r()) / n) * 100,
          d = -r() * t,
          vx = Math.round((r() - 0.5) * 40),
          giro = Math.round((r() - 0.5) * 400),
          // só as da frente viram de lado. As do fundo, de perfil, miúdas, viram um risquinho; as do meio, em 3D,
          // travavam a tela no desktop (lá elas dobram). O sorteio do meio fica, pra chuva não mudar de lugar
          vira = k && r() < 0.4 && k === CHUVA.length - 1 ? 360 : 0,
          cor = CORES_CHUVA[Math.floor(r() * CORES_CHUVA.length)],
          // a sombra só nas da frente: atrás ninguém repara nela, e com as do meio dobradas ela pesava
          frente = k === CHUVA.length - 1 ? ' frente' : '';
        const estilo = `--x:${x.toFixed(1)}%;--s:${s}px;--t:${t.toFixed(2)}s;--d:${d.toFixed(2)}s;--vx:${vx}px;--r:${giro}deg;--ry:${vira}deg;--op:${op};z-index:${k}`;
        // a que vira de lado ganha espessura (duas caras e a lateral em facetas): de perfil ela não some
        if (vira)
          return `<span class="fichinha moeda ${cor}" style="${estilo}"><img src="${diva()}" alt=""><img src="${diva()}" alt="">${FACETAS}</span>`;
        return `<img class="fichinha ${cor}${frente}" src="${diva()}" alt="" style="${estilo}">`;
      });
    }).join('');
  }
  const EXEMPLOS_ANO = EN?.EXEMPLOS_ANO || [
    'churras',
    'praia',
    'rolê',
    'reggae',
    'pizza',
    'almocinho',
    'brunch',
    'réveillon',
    'festival',
    'pastelzinho',
    'churras do zé',
    'praia do forte',
    'rolê de domingo',
    'reggae na praça',
    'pizza de sexta',
    'almocinho da firma',
    'brunch das amigas',
    'réveillon 2027',
    'festival de verão',
    'pagode de domingo',
    'piscina em leones',
    'rpg de quinta',
    'carnaval da bahia',
  ];
  // no natal, os rolês de fim de ano
  const EXEMPLOS_NATAL = [
    'ceia',
    'confra',
    'natal',
    'chester',
    'panetone',
    'rabanada',
    'pavê',
    'réveillon',
    'amigo secreto',
    'amigo oculto',
    'ceia da vó',
    'confra da firma',
    'ceia do condomínio',
    'chester da tia',
    'pavê do tio',
    'rabanada da vó',
    'sobra da ceia',
    'natal na praia',
    'vaquinha do noel',
    'churras de natal',
    'amigo da onça',
    'réveillon 2027',
  ];
  /** o "ex:" do campo já chega com dois exemplos escritos, para, e anda um de cada vez (1 2 → 2 3 → 3 4):
   * o primeiro desliza pra trás do "ex:" enquanto o novo se escreve no fim. O placeholder só anda de letra em
   * letra (dá pulinho), então quem anda é uma camada por cima do campo; o placeholder fica transparente,
   * acompanhando o texto pra quem lê a tela. A dupla cabe no campo do celular (até 22 letras somando as duas) e uma raiz não
   * volta logo (réveillon e réveillon 2027). Para sozinho quando o campo sai da tela; com movimento reduzido fica
   * em praia, churras
   * @param {HTMLInputElement} campo */
  function trocaExemplo(campo) {
    if (semMovimento()) return;
    const EXEMPLOS = natal() ? EXEMPLOS_NATAL : EXEMPLOS_ANO;
    const raiz = (/** @type {string} */ x) => x.split(' ')[0],
      sorteia1 = (/** @type {string[]} */ l) => l[Math.floor(Math.random() * l.length)];
    let primeiro = sorteia1(EXEMPLOS),
      vistos = [raiz(primeiro)];
    const proximo = (/** @type {string} */ de) => {
      const cabe = (/** @type {string} */ x) => de.length + x.length <= 22 && !vistos.includes(raiz(x));
      // rodou a lista toda: só a de agora fica vista, pra não repetir em seguida
      if (!EXEMPLOS.some(cabe)) vistos = [raiz(de)];
      const x = sorteia1(EXEMPLOS.filter(cabe));
      vistos.push(raiz(x));
      return x;
    };
    let segundo = proximo(primeiro);
    const caixa = /** @type {HTMLElement} */ (campo.parentElement),
      ex = /** @type {HTMLElement} */ (caixa.querySelector('.exemplo'));
    // o texto mora em data-t e sai por ::before: fica fora do texto do cartão, quem lê a tela fica com o placeholder
    ex.innerHTML = '<span class="janela"><span class="trilho"></span></span>';
    const trilho = /** @type {HTMLElement} */ (ex.querySelector('.trilho')),
      dorme = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));
    caixa.classList.add('anda');
    (async () => {
      let texto = `${primeiro}, ${segundo}`;
      trilho.dataset.t = texto;
      campo.placeholder = diz`ex: ${texto}`;
      while (campo.isConnected) {
        await dorme(3200);
        const novo = proximo(segundo),
          sai = primeiro.length + 2,
          entra = `, ${novo}`,
          ms = 190 * Math.max(sai, entra.length);
        // a fonte é monoespaçada: andar `sai` ch esconde exatamente "primeiro, " atrás do "ex:"
        trilho.style.transition = `transform ${ms}ms linear`;
        trilho.style.transform = `translateX(-${sai}ch)`;
        for (let k = 1; campo.isConnected && k <= entra.length; k++) {
          trilho.dataset.t = texto + entra.slice(0, k);
          await dorme(ms / entra.length);
        }
        // chegou: volta o trilho pro lugar já sem o primeiro, sem transição, e ninguém vê a troca
        texto = `${segundo}, ${novo}`;
        trilho.style.transition = 'none';
        trilho.style.transform = '';
        trilho.dataset.t = texto;
        campo.placeholder = diz`ex: ${texto}`;
        primeiro = segundo;
        segundo = novo;
      }
    })();
  }
  /** a chuva é enfeite: entra vazia e só enche quando o navegador folga, pra não atrasar o cartão */
  function chove() {
    const enche = () => {
      const c = $('#overlayBox .chuva');
      // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
      if (c && !c.childElementCount) c.innerHTML = fichasDaChuva();
    };
    if ('requestIdleCallback' in window) requestIdleCallback(enche, { timeout: 1500 });
    else setTimeout(enche, 300);
  }
  function estreia() {
    const parada = estreiaRodou || semMovimento(),
      // mesma conta do digitaTitulo: sem título digitando, a comanda não espera por ele
      digita = visitas === 1 && !tituloJaAnimou && !semMovimento();
    estreiaRodou = true;
    const chuva = semMovimento() ? '' : '<div class="chuva" aria-hidden="true"></div>';
    return `${chuva}<div class="comandinha${parada ? ' parada' : digita ? '' : ' roda'}" aria-hidden="true">
      <div class="row f1"><span class="l"><span class="nm" style="color:${corDe(0)}">francisquinha</span> ${diz('pagou')} ${natal() ? 'o chester' : diz('a janta')}</span><span class="d"></span><span class="v">${reais(9000)}</span></div>
      <div class="row paid novo f2" style="--ri:${corDe(1)}"><span class="l"><span class="n"><span class="nm" style="color:${corDe(1)}">teobaldo</span> <span data-t="${diz('deve')}">${diz('deve')}</span></span><span class="stampbox"><span class="stamp" style="color:${corDe(1)}">${diz('pago')}</span></span></span><span class="d"></span><span class="v" data-t="${reais(3000)}">${reais(3000)}</span></div>
      <div class="row f3"><span class="l"><span class="nm" style="color:${corDe(2)}">beleleuson</span> ${diz('deve')}</span><span class="d"></span><span class="v">${reais(3000)}</span></div>
      <img class="fichinha cai" src="${diva()}" alt="" style="--s:34px"></div>`;
  }
  /** solta a comandinha e avisa quando ela termina (o tempo é o da última animação dela no style.css) */
  const COMANDA_MS = 3600;
  function rodaComanda() {
    const c = $('#overlayBox .comandinha:not(.parada)');
    if (!c) return Promise.resolve();
    c.classList.add('roda');
    return new Promise((ok) => setTimeout(ok, COMANDA_MS));
  }
  /** o ponto final do título é uma ficha: cai quando ele aparece e rola pra fora quando some (foi-se o último pila)
   * @param {boolean} entrou @param {HTMLElement} t */
  function fichaDoPonto(entrou, t) {
    if (!t.isConnected) return;
    // sem medir nada: absoluta e sem left/top, a ficha fica onde o texto acaba (o zoom do desktop não desalinha)
    if (entrou)
      // eslint-disable-next-line no-unsanitized/method -- img com a ficha do próprio site
      t.insertAdjacentHTML('afterend', `<img class="fichinha ponto" src="${diva()}" alt="" aria-hidden="true">`);
    else {
      const f = t.parentElement?.querySelector('.fichinha.ponto');
      if (!f) return;
      f.classList.add('foge');
      f.addEventListener('animationend', () => f.remove(), { once: true });
    }
  }
  /** a tela inicial: Meus eventos com ✕ e o campo pra outro. Com evento aberto (toque no nome dele) é a mesma
   * tela, sem a nota atrás e sem a estreia (a chuva e a comandinha são de quem chega), e ganha o voltar,
   * e o evento aberto vem marcado na lista. O link e o QR ficam no botão de compartilhar */
  function showGate(msg) {
    const aberto = !!groupId;
    if (!aberto) $('#app').classList.add('loading', 'nospin');
    // quem já tem evento neste aparelho cai na lista; o convite e o foco no campo são pra quem chega
    const evs = meusEventos(),
      botao = diz('Bora');
    const chegou = !msg && !evs.length && !aberto;
    // o mesmo campo cria e entra: quem chega sem código precisa saber que um nome qualquer já serve
    const intro = chegou
      ? `<div class="c" style="text-transform:none;font-size:18px;line-height:1.4;margin:6px 0 8px">${natal() ? 'ho ho ho, racha a ceia.' : diz('racha a conta do rolê.')}<br>${diz('sem app, sem cadastro.')}</div>
      ${estreia()}`
      : '';
    // os títulos da tela ficam no meio da linha de corte (o .corte, como na nota), sem os ***: a linha já separa as seções.
    // O título é botão: abre o código pessoal, ou, com a digital à mão, o menuzinho dos dois
    const titulo = `<h2 class="corte"><button type="button" id="evMenu" class="evMenu" ${temDigital() ? 'aria-haspopup="true" aria-expanded="false" aria-controls="evMenuBox"' : 'aria-haspopup="dialog"'}><span class="nome">${diz('Meus eventos')}</span></button></h2>${temDigital() ? menuDigital(evs.length > 0) : ''}`;
    // sem evento, a tela é só o convite e o campo: nem Meus eventos nem Criar evento. O extrato fecha a lista, como o total da nota
    const lista = evs.length
      ? `${titulo}${listaEventos(evs, true)}${extratoEventos(evs)}<h2 class="corte">${diz('Outro evento')}</h2>`
      : '';
    // aparelho vazio com a digital: o entrar com ela vira um link solto, embaixo do campo
    const entraSolto =
      !evs.length && temDigital()
        ? '<div class="c"><a class="link" id="digEntra" role="button" tabindex="0">entrar com a digital</a></div>'
        : '';
    overlay(
      `<div class="cordao" aria-hidden="true"></div><h1><span id="tituloGate">${diz('tô lisa')}</span></h1>${
        evs.length
          ? `<div class="c muted" id="taglineGate" style="margin:-2px 0 6px;text-transform:none">${subtituloEventos(evs)}</div>`
          : ''
      }${intro}${lista}${
        msg || !evs.length
          ? `<p class="muted recado"${msg ? '' : ' style="color:var(--ink2);text-wrap:balance"'}>${esc(msg || (natal() ? 'qualquer nome serve, até de rena!' : diz('qualquer nome serve!')))}</p>`
          : ''
      }
      <form id="gateForm" class="lado" autocomplete="off" style="display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center"><span class="campoEx"><input id="gateCode" placeholder="${natal() ? 'ex: amigo secreto, ceia' : diz('ex: praia, churras')}" required autocapitalize="none"><span class="exemplo" aria-hidden="true"></span></span><button class="small">${botao}</button></form>
      <p id="gateErr" class="status err" style="margin:0"></p>${entraSolto}<div class="c" style="display:flex;justify-content:center;gap:8px"><button id="instalarGate" class="ico amb hidden">${BAIXAR_SVG} ${diz('instalar')}</button></div>${
        // o Fernando (o dono) chega no admin pela tela inicial e pela de outro evento, num botão maior e mais abaixo
        souFernando()
          ? `<div class="c adminLinha"><button id="adminBtn" class="ico amb">${CHAVE_SVG} admin</button></div>`
          : ''
      }${aberto ? `<div class="c voltar"><button id="evBack" class="ghost">${diz('voltar')}</button></div>` : ''}`,
      !aberto,
    );
    mostraInstalar();
    if (aberto) {
      // é uma tela, não um cartão: a nota some de trás (o .fora) e o voltar do navegador volta pro evento
      $('#app').classList.add('fora');
      if (!history.state?.gate) history.pushState({ gate: 1 }, '');
      $('#evBack').onclick = () => (history.state?.gate ? history.back() : closeOverlay());
    }
    if ($('#adminBtn')) $('#adminBtn').onclick = () => location.assign('admin/');
    if (!aberto) digitaTitulo($('#tituloGate'), chegou ? fichaDoPonto : undefined, chegou ? rodaComanda : undefined);
    if (chegou) chove();
    trocaExemplo($('#gateCode'));
    // se a fonte demora e o título não chega no "!!!", a comanda não fica escondida pra sempre
    if (chegou) setTimeout(() => $('#overlayBox .comandinha')?.classList.add('roda'), 6000);
    // autofocus rolava o cartão até o campo (o título sumia em cima, no notebook) e, no celular, abria o
    // teclado por cima da estreia: o foco vem sem rolar, e só onde tem teclado de verdade
    if (!evs.length && !matchMedia('(pointer: coarse)').matches) $('#gateCode').focus({ preventScroll: true });
    /** @param {MeuEvento} e */
    const esquece = (e) => esqueceEvento(e, () => showGate());
    ligaEventos(evs, esquece);
    atualizaDatas(evs, true, esquece);
    ligaDigital();
    if ($('#evMenu') && !temDigital()) $('#evMenu').onclick = cartaoCodigo;
    $('#gateForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = ev.target.querySelector('button');
      // dois toques no botão criariam dois eventos: ele fica apagado até a página mudar
      if (btn.disabled) return;
      // com um evento aberto, o outro entra pelo endereço: o começo do app faz o resto
      if (aberto) {
        const { code, quem, link, meu } = codigoDoCampo($('#gateCode').value);
        if (!code) return;
        if (code === roomName) return closeOverlay();
        btn.disabled = true;
        // nome digitado vai pelo ?novo=, que cria direto ou pergunta se o nome já é de outra turma;
        // link (ou código com final) vai pelo ?evento=, que abre ou pergunta se não achar
        const novo = !link && !meu && !pareceLink(code);
        location.href =
          location.pathname + (novo ? '?novo=' : '?evento=') + encodeURIComponent(code) + (quem ? '&quem=' + quem : '');
        return;
      }
      btn.disabled = true;
      btn.textContent = diz('Abrindo…');
      const code = $('#gateCode').value;
      try {
        const c = codigoDoCampo(code);
        quemDoLink = c.quem;
        await enterRoom(c.code, !c.link && !c.meu);
      } catch (e) {
        // o "Não achei …" toma o lugar do cartão: voltando dele, o cartão do código volta junto
        if (!$('#gateForm')) {
          showGate();
          $('#gateCode').value = code;
        }
        $('#gateErr').textContent = e.message;
        btn.disabled = false;
        btn.textContent = botao;
      }
    };
  }
  /** o nome do jeito que a busca compara: minúsculo e sem acento */
  const buscaNome = (t) =>
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  /** a galera de sempre: quem aparece nos meus eventos (a cópia do aparelho), uma vez por nome, quem
   *  vem em mais eventos primeiro. Quem já está neste evento fica de fora @returns {Person[]} */
  function galeraDeSempre() {
    /** @type {Map<string, { p: Person, n: number, at: number }>} */ const vistos = new Map();
    for (const e of meusEventos()) {
      if (e.id === groupId || !e.snap) continue;
      for (const p of e.snap.people) {
        const k = buscaNome(p.name),
          v = vistos.get(k);
        if (!v) vistos.set(k, { p, n: 1, at: e.at });
        else v.n++; // a lista vem do mais novo: o id que fica é o do evento mais recente
      }
    }
    return [...vistos.values()]
      .filter(({ p }) => !nomeExiste(p.name) && !state.people.some((x) => x.id === p.id))
      .sort((a, b) => b.n - a.n || b.at - a.at)
      .slice(0, 12)
      .map(({ p }) => p);
  }
  /** a bolinha da pessoa: só a cor dela, sem letra */
  const bolinha = (p) => `<span class="bola" style="background:${colorOf(p.id)}"></span>`;
  /** o Quem vai? aberto agora: quantas pessoas o evento tinha ao abrir e quem eu escrevi na casinha
   *  (o primeiro é o do "seu nome") @type {{ antes: number, escritos: string[] }} */
  let quemVai = { antes: 0, escritos: [] };
  /** primeira vez no evento: monta a lista de gente antes de perguntar quem é você. Cada pessoa é
   * uma bolinha na cor dela, e a casinha vazia do fim já espera a próxima: enter põe e volta pra ela.
   * Quem ainda não é ninguém vê "seu nome" na casinha (já escrito, se o aparelho sabe), e esse nome vira
   * ele no Pronto: ninguém diz quem é duas vezes */
  function showSetup() {
    // redesenho (pôs, tirou, voltou da turma) segue a mesma conta; abrir de novo começa outra
    if (!$('#setupForm') && !$('#turmaGo')) quemVai = { antes: state.people.length, escritos: [] };
    // quem já tem conta no evento (ou é você) não sai pelo ✕: o Quem vai? reabre pelo "+ outra pessoa"
    const temConta = (id) =>
      id === me || state.expenses.some((e) => e.payer === id || e.among.includes(id) || (e.shares && id in e.shares));
    const list = state.people
      .map(
        (p) =>
          `<div class="row pessoa" style="--cor:${colorOf(p.id)}">${bolinha(p)}<span class="l" contenteditable="plaintext-only" spellcheck="false" data-renome="${p.id}">${esc(p.name)}</span><span class="v">${temConta(p.id) ? '' : `<button class="ico" data-drop="${p.id}" title="${diz('tirar')}" aria-label="${diz`tirar ${esc(p.name)}`}">✕</button>`}</span></div>`,
      )
      .join('');
    const n = state.people.length;
    // a casinha é o "seu nome" até eu escrever o primeiro; o nome que o aparelho sabe já vem nela
    const seuNome = !temMe() && !quemVai.escritos.length,
      nomeSabido = seuNome && typeof device().myName === 'string' ? device().myName : '',
      jaVem = nomeSabido && !nomeExiste(nomeSabido) ? nomeSabido : '';
    // lista vazia: a turma de um dos meus eventos vem num toque, da cópia do aparelho (abre sem internet)
    const turmas = n
      ? []
      : meusEventos()
          .filter((e) => e.id !== groupId && e.snap && e.snap.people.length)
          .slice(0, 3);
    const galera = temGalera() ? galeraDeSempre() : [];
    const chipsGalera = galera.length
      ? `<div class="c muted recado" style="text-transform:none">a galera de sempre</div><div class="chips galera">${galera
          .map(
            (p) =>
              `<button class="chip" data-galera="${p.id}" data-busca="${esc(buscaNome(p.name))}" style="--cor:${corDe(n)}"><span class="bola">+</span>${esc(p.name)}</button>`,
          )
          .join('')}</div>`
      : '';
    const trazer = turmas.length
      ? `<div class="hr"></div><div class="c muted recado" style="text-transform:none">${diz('ou traga a turma de')}</div><div class="evs turmas">${turmas
          .map(
            (e) =>
              `<div class="ev" data-turma="${e.id}" role="button" tabindex="0"><div class="row"><span class="l">${esc(e.nome)}</span><span class="d"></span><span class="v">${quantos(e.snap.people.length)}</span></div><div class="sub"><span>${esc(e.snap.people.map((p) => p.name).join(', '))}</span></div></div>`,
          )
          .join('')}</div>`
      : '';
    overlay(
      `<h2 class="pergunta">${diz('Quem vai?')}</h2><div class="c muted recado" style="text-transform:none">${diz('um nome por vez, enter pro próximo')}</div>
      ${list}
      <form id="setupForm" autocomplete="off" class="pessoa nova" style="--cor:${corDe(n)}">
        <span class="bola">+</span><input id="setupName" placeholder="${seuNome ? diz('seu nome') : diz('mais alguém?')}" value="${esc(jaVem)}" maxlength="30" enterkeyhint="next"></form>
      <button id="setupMais" class="ghost casinha">${diz('+ outra pessoa')}</button>${chipsGalera}${trazer}
      <button id="setupGo" class="big" style="margin-top:14px" ${n || jaVem ? '' : 'disabled'}>${diz('Pronto')}</button>
      <div class="c voltar"><button id="setupLeave" class="ghost">${diz('fechar')}</button></div>`,
    );
    // o nome que ficou na caixa também entra: no Pronto e no +, ninguém perde o que digitou
    // no Pronto, um nome repetido na caixa só fica de fora: a pessoa já está na lista
    const poe = (pronto = false) => {
      const name = $('#setupName').value.trim();
      if (!name) return true;
      if (nomeExiste(name)) return pronto || (toast(diz('Já tem alguém com esse nome. Põe o sobrenome?')), false);
      const id = uid();
      state.people.push({ id, name, at: Date.now() });
      quemVai.escritos.push(id);
      commit();
      return true;
    };
    // a cor de quem entra já é sabida (é a da próxima posição, corDe(n)): a casinha pinta na primeira letra
    $('#setupName').oninput = () => {
      const tem = !!$('#setupName').value.trim();
      $('#setupForm').classList.toggle('digitando', tem);
      $('#setupGo').disabled = !state.people.length && !tem;
      // digitando, a galera fica só com quem bate com o começo do nome
      const busca = buscaNome($('#setupName').value);
      for (const b of inputs('#overlayBox [data-galera]'))
        b.hidden = !!busca && !(b.dataset.busca || '').split(' ').some((w) => w.startsWith(busca));
    };
    // tocar no nome deixa editar ali mesmo: enter ou sair da caixa grava; vazio ou repetido volta ao que era
    for (const el of inputs('#overlayBox [data-renome]')) {
      const p = state.people.find((x) => x.id === el.dataset.renome);
      if (!p) continue;
      el.onkeydown = (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          el.blur();
        }
        if (ev.key === 'Escape') {
          ev.preventDefault(); // desfaz o nome, sem fechar o cartão
          el.textContent = p.name;
          el.blur();
        }
      };
      el.onblur = () => {
        const novo = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30);
        if (novo === p.name) return void (el.textContent = p.name);
        if (!novo || state.people.some((x) => x.id !== p.id && x.name.toLowerCase() === novo.toLowerCase())) {
          if (novo) toast(diz('Já tem alguém com esse nome. Põe o sobrenome?'));
          return void (el.textContent = p.name);
        }
        p.name = renomes[p.id] = novo;
        el.textContent = novo;
        commit();
      };
    }
    $('#setupForm').onsubmit = (ev) => {
      ev.preventDefault();
      if ($('#setupName').value.trim() && poe()) showSetup();
    };
    $('#setupMais').onclick = () => (poe() ? showSetup() : $('#setupName').focus());
    // o ✕ vai pro deleted também: senão o merge() traz a pessoa de volta do banco no próximo sync
    for (const b of inputs('#overlayBox [data-drop]'))
      b.onclick = () => {
        state.people = state.people.filter((p) => p.id !== b.dataset.drop);
        state.deleted.push(b.dataset.drop);
        quemVai.escritos = quemVai.escritos.filter((id) => id !== b.dataset.drop); // tirei o meu nome: a casinha volta a ser o "seu nome"
        commit();
        showSetup();
      };
    // quem vem da galera é a mesma pessoa dos outros eventos; tirada deste aqui antes, volta com id novo
    // (o deleted não deixa o id voltar)
    for (const b of inputs('#overlayBox [data-galera]'))
      b.onclick = () => {
        const p = galera.find((x) => x.id === b.dataset.galera);
        if (!p || nomeExiste(p.name)) return showSetup();
        $('#setupName').value = '';
        state.people.push({ id: state.deleted.includes(p.id) ? uid() : p.id, name: p.name, at: Date.now() });
        commit();
        showSetup();
      };
    for (const el of inputs('#overlayBox [data-turma]')) {
      const e = turmas.find((x) => x.id === el.dataset.turma);
      if (!e) continue;
      el.onclick = () => showTurma(e);
    }
    // evento de uma pessoa só: não há o que perguntar, quem criou é ela. Quem veio com a turma já é alguém
    // quem já é alguém e voltou pra pôr mais gente só fecha: continua sendo quem era. Quem não era ninguém
    // é o nome que escreveu no "seu nome". No evento que já tinha gente (o "não tô aqui"), só se escreveu
    // um nome: com vários, pode estar pondo a turma, e o "Quem é você?" do topo da nota pergunta
    $('#setupGo').onclick = () => {
      if (!poe(true) || !state.people.length) return;
      if (!temMe()) {
        const { antes, escritos } = quemVai;
        const eu = state.people.length === 1 ? state.people[0].id : antes && escritos.length > 1 ? '' : escritos[0];
        if (eu) return souEu(eu);
      }
      closeOverlay();
      render();
    };
    // sair (ou tocar fora) só fecha: a nota fica esperando o toque no "quem é você?"
    $('#setupLeave').onclick = closeOverlay;
    $('#setupName').focus();
    // o nome que já veio fica marcado: quem está pondo a turma de outro digita por cima
    if (jaVem) {
      $('#setupForm').classList.add('digitando');
      $('#setupName').select();
    }
  }
  /** a turma de outro evento: as mesmas pessoas, com os mesmos ids e na mesma ordem (a cor de
   *  cada uma vem junto), e eu continuo sendo quem eu era lá. Gasto nenhum vem. Chave pix, só
   *  a minha, gravada de novo com um tok deste evento: a dos outros travaria a deles aqui
   *  @param {MeuEvento} e */
  function showTurma(e) {
    const gente = /** @type {Room} */ (e.snap).people,
      fora = new Set(),
      chave = e.me && !EN ? minhaChave(gente.find((p) => p.id === e.me)?.name) : '';
    const desenha = () => {
      const ficam = gente.filter((p) => !fora.has(p.id)),
        vem = ficam.length;
      // a cor é a que a pessoa vai ter no evento novo: quem fica de fora empurra as de trás
      const cor = (p) => PALETTE[Math.max(0, ficam.indexOf(p)) % PALETTE.length];
      overlay(
        `<h2 class="pergunta">${diz`A turma de ${esc(e.nome)}`}</h2><div class="c muted recado" style="text-transform:none">${diz('toque em quem não vai')}</div>
        <div class="chips turma">${gente
          .map(
            (p) =>
              `<button class="chip${fora.has(p.id) ? '' : ' on'}" data-quem="${p.id}" style="--cor:${cor(p)}"><span class="bola"></span>${esc(p.name)}${p.id === e.me ? ` (${diz('eu')})` : ''}</button>`,
          )
          .join('')}</div>
        ${chave && !fora.has(e.me) ? `<div class="c turmaPix"><label class="chip on"><input type="checkbox" id="turmaPix" checked>usar minha chave pix</label><div class="muted">${esc(chave)}</div></div>` : ''}
        <button id="turmaGo" class="big" style="margin-top:14px" ${vem ? '' : 'disabled'}>${vem === 1 ? diz('trazer 1 pessoa') : diz`trazer ${vem} pessoas`}</button>
        <div class="c voltar"><button id="turmaVolta" class="ghost">${diz('voltar')}</button></div>`,
      );
      for (const b of inputs('#overlayBox [data-quem]'))
        b.onclick = () => {
          const id = b.dataset.quem;
          if (fora.has(id)) fora.delete(id);
          else fora.add(id);
          desenha();
        };
      if ($('#turmaPix'))
        $('#turmaPix').onchange = () => $('#turmaPix').closest('.chip').classList.toggle('on', $('#turmaPix').checked);
      $('#turmaVolta').onclick = showSetup;
      $('#turmaGo').onclick = () => {
        const comPix = !!$('#turmaPix') && $('#turmaPix').checked;
        const jaTem = (p) => state.people.some((x) => x.id === p.id || x.name.toLowerCase() === p.name.toLowerCase());
        for (const p of gente)
          if (!fora.has(p.id) && !state.deleted.includes(p.id) && !jaTem(p))
            state.people.push({ id: p.id, name: p.name, at: p.at });
        state.people.sort((a, b) => a.at - b.at);
        commit();
        if (e.me && state.people.some((p) => p.id === e.me)) {
          souEu(e.me);
          if (comPix) putPix(e.me, chave);
        }
        showSetup();
      };
    };
    desenha();
  }
  /** evento quitado: o próximo rolê nasce com a mesma turma. O nome cria pelo ?novo=, e o &turma=
   *  abre direto o cartão da turma deste evento */
  function proximoRole() {
    overlay(
      `<h2 class="pergunta">${diz('Bora pro próximo?')}</h2><div class="c muted recado" style="text-transform:none">${diz('a mesma turma, a conta do zero')}</div>
      <form id="proxForm" autocomplete="off" style="display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center"><input id="proxNome" placeholder="${diz('ex: praia, churras')}" required autocapitalize="none"><button class="small">${diz('Bora')}</button></form>
      <div class="c voltar"><button id="proxVolta" class="ghost">${diz('voltar')}</button></div>`,
    );
    $('#proxVolta').onclick = closeOverlay;
    $('#proxForm').onsubmit = (ev) => {
      ev.preventDefault();
      const nome = $('#proxNome').value.trim().toLowerCase();
      if (nome) location.href = `${location.pathname}?novo=${encodeURIComponent(nome)}&turma=${groupId}`;
    };
  }
  // trocar de pessoa é uma nota nova: o risco, as voltas do círculo e a piscada
  // do ✔ recomeçam, senão a conta do outro aparece já riscada e parada
  function souEu(v) {
    me = v;
    setRoom('me', me);
    if (temMe()) setDevice('myName', nameOf(me)); // o palpite de quem eu sou num evento que não tem a minha turma
    donoMemo = null;
    chaveSozinha();
    rearmaAnims();
    closeOverlay();
    render();
    $('#payer').value = me;
    updateHint();
    ficha.rejoga();
  }
  /** quem ainda não é ninguém escolhe com um toque no nome, os mesmos botões do topo da nota; quem já
   *  é alguém vê o próprio nome no menu, que só abre se tocar pra trocar */
  function showWho() {
    if (!temMe()) {
      overlay(`<h2>${diz('Quem é você?')}</h2>${linkpras(state.people, 'sou')}
      <div class="c voltar"><a class="link" id="whoNova" role="button" tabindex="0">${diz('+ outra pessoa')}</a></div>`);
      for (const b of inputs('#overlayBox [data-sou]')) b.onclick = () => souEu(b.dataset.sou);
      // "+ outra pessoa" leva pro Quem vai?, onde dá pra pôr uma ou várias de uma vez
      $('#whoNova').onclick = showSetup;
      return;
    }
    const opts = state.people
      .map((p) => `<option value="${p.id}"${p.id === me ? ' selected' : ''}>${esc(p.name)}</option>`)
      .join('');
    overlay(`<h2>${diz('Quem é você?')}</h2>
      <form id="whoForm"><select id="whoSel">${opts}<option value="__new">${diz('+ outra pessoa')}</option></select></form>${whoPix()}`);
    // escolher já é confirmar: quem é você não tem botão de continuar. "+ outra pessoa" leva pro
    // Quem vai?, sem deixar de ser quem você é
    $('#whoSel').onchange = () => {
      const v = $('#whoSel').value;
      if (v === '__new') return showSetup();
      if (v) souEu(v);
    };
    $('#whoForm').onsubmit = (ev) => ev.preventDefault();
    if ($('#pixTroca')) $('#pixTroca').onclick = savePix;
    if ($('#pixNova')) $('#pixNova').onclick = savePix;
    if ($('#pixMinha')) $('#pixMinha').onclick = usaMinhaChave;
    if ($('#pixDigital')) $('#pixDigital').onclick = liberaPix;
    if ($('#pixApaga'))
      $('#pixApaga').onclick = async () => {
        if (await ask('Apagar a chave pix?', esc(pixKeys[me]), 'apagar', true)) putPix(me, '');
      };
  }
  // trocar e apagar a chave só aparecem no aparelho que cadastrou: é ele que tem o tok
  // o cartão nunca fica mudo sobre o pix: sem chave, cadastra (a de outro evento num toque, ou outra
  // pelo cartão); com chave de outro aparelho, diz por que não troca
  function whoPix() {
    if (!me || !pixReady) return '';
    const k = pixKeys[me],
      minha = minhaChave();
    const corpo = !k
      ? minha
        ? `<div class="c">${botaoMinhaChave('pixMinha', minha)}</div><div class="c" style="margin-top:8px"><button class="small ghost" id="pixNova">outra chave</button></div>`
        : `<div class="c"><button class="ico amb" id="pixNova">${PIX_SVG}${KEY_SVG} cadastrar chave pix</button></div>`
      : linha('meu pix', esc(k), '', '', '', ' style="text-transform:none"') +
        ((room().pixTokens || {})[me]
          ? `<div class="c" style="margin-top:8px;display:flex;gap:10px;justify-content:center"><button class="small" id="pixTroca">trocar</button><button class="small ghost" id="pixApaga" style="color:var(--red)">apagar</button></div>`
          : `<p class="muted" id="pixOutro" style="margin:6px 0 0;text-align:center;text-transform:none">cadastrada em outro aparelho: só ele troca</p>` +
            (temDigital()
              ? `<div class="c" style="margin-top:8px"><button class="small" id="pixDigital">é minha: liberar com a digital</button></div>`
              : ''));
    return `<div id="whoPix"><div class="hr"></div>${corpo}</div>`;
  }
  function showLost() {
    clearInterval(pollTimer);
    $('#app').classList.add('loading', 'nospin');
    const cached = cacheLoad();
    overlay(
      `<h2>${diz('Sumiu!')}</h2><p class="muted recado">${cached ? diz('esse evento não tá mais aqui, mas teu celular guardou uma cópia.') : diz('esse evento não tá mais aqui. confere o link com quem te mandou.')}</p>
      ${cached ? `<button id="restoreBtn" class="big">${diz('trazer de volta')}</button>` : ''}<div class="c" style="margin-top:8px"><button id="lostBack" class="ghost">${diz('voltar')}</button></div>`,
      true,
    );
    if (cached)
      $('#restoreBtn').onclick = async () => {
        try {
          await apiPut(groupId, cached);
          location.reload();
        } catch (e) {
          toast(diz('Não deu pra trazer de volta, tenta de novo'));
        }
      };
    // o evento não existe mais: sai da lista também (a gaveta fica, com a cópia e o tok do pix)
    $('#lostBack').onclick = () => {
      esconde(groupId);
      leave();
    };
  }

  // #endregion
  // #region entrar num evento
  // ---------- entrar num evento (código → id no banco) ----------
  /** o que a pessoa pôs no campo vira código. O que ela tem no zap é o link, sozinho ou no meio da
   *  mensagem: o código sai do ?evento= (ou do ?senha= antigo) e o &quem= do mesmo link vem junto.
   *  Nome igual ao de um evento da lista é esse evento, não um novo com o mesmo nome
   *  (`meu`: o evento pode ter sumido do banco, e aí ele pergunta antes de criar outro em silêncio)
   *  @returns {{ code: string, quem: string|null, link: boolean, meu?: boolean }} */
  function codigoDoCampo(texto) {
    const t = texto.trim(),
      // só o que o encodeURIComponent gera: o <input> tira a quebra de linha, e o texto de depois grudaria no código
      m = t.match(/[?&](?:evento|senha)=([\w%.~!*'()-]+)/);
    if (m) {
      const link = t.slice(m.index).split(/\s/)[0],
        q = link.match(/[?&]quem=([\w%.~!*'()-]+)/);
      let code = m[1];
      try {
        code = decodeURIComponent(code.replace(/\+/g, ' '));
      } catch {}
      return { code: code.trim().toLowerCase(), quem: q && /^[a-z0-9]{1,32}$/.test(q[1]) ? q[1] : null, link: true };
    }
    const code = t.toLowerCase(),
      evs = meusEventos(),
      meu = evs.find((e) => e.code === code) || evs.find((e) => e.nome.trim().toLowerCase() === code);
    return { code: meu ? meu.code : code, quem: null, link: false, meu: !!meu };
  }
  /** código com cara de sorteado (os 10 de agora, ou o final de 6 dos eventos de antes, com algum número e alguma
   *  letra): veio de um link, não é nome de evento novo */
  function pareceLink(code) {
    return /^(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{6}$/.test(code) || /-(?=[a-z]*\d)[a-z0-9]{6}$/.test(code);
  }
  /** o código de um evento novo: 6 letras e números sorteados (36⁶), sem o nome, com pelo menos um de cada. O nome
   *  fica só no evento, e o link fica curto */
  function codigoNovo() {
    for (;;) {
      const c = sorteia(6);
      if (/\d/.test(c) && /[a-z]/.test(c)) return c;
    }
  }
  const ENGASGOU = diz('a internet engasgou. tenta de novo?');
  /** o nome digitado já é de um evento fora da lista: o padrão é criar o meu (com código sorteado);
   *  "abrir esse mesmo" fica pro evento antigo da própria turma, de antes do código sorteado
   *  @returns {Promise<'meu'|'esse'|null>} */
  function escolheNomeOcupado(code) {
    return new Promise((res) => {
      overlay(
        `<h2>${diz`Já tem um "${esc(code)}"`}</h2><p class="muted recado">${diz('de outra turma. O teu ganha um código só dele, à prova de enxerido.')}</p><button id="okBtn" class="big">${diz('criar o meu')}</button><div class="c voltar"><button id="abreEsse" class="ghost">${diz('abrir esse mesmo')}</button><button id="cancelBtn" class="ghost">${diz('voltar')}</button></div>`,
      );
      overlayCancel = () => res(null);
      const fecha = (/** @type {'meu'|'esse'|null} */ r) => () => {
        overlayCancel = null;
        closeOverlay();
        res(r);
      };
      $('#okBtn').onclick = fecha('meu');
      $('#abreEsse').onclick = fecha('esse');
      $('#cancelBtn').onclick = fecha(null);
      $('#okBtn').focus();
    });
  }
  /** `digitou` é o nome escrito no campo, que cria sem perguntar; `turma` é o evento (meu) de onde vem a turma */
  async function enterRoom(code, digitou = false, turma = '') {
    if (!code) throw new Error(diz('digita um nome.'));
    if (!DB) throw new Error(diz('site em manutenção, volta já.'));
    let id = await sha(code),
      existing = null;
    try {
      existing = await apiGet(id);
    } catch (e) {
      if (!e.notFound) throw new Error(ENGASGOU, { cause: e });
    }
    let criou = false;
    // nome digitado sem código sorteado que já existe é de outra turma (evento de antes do sorteio, ou gravado
    // direto no banco): abrir sem perguntar punha a pessoa no "churras" de estranho, pix dele e tudo
    if (existing && digitou && !pareceLink(code)) {
      const r = await escolheNomeOcupado(code);
      if (!r) throw new Error(diz('beleza, não criei nada.'));
      if (r === 'meu') existing = null;
    }
    // nome digitado no campo é pedido de evento: cria direto. Só pergunta o que chegou por link
    if (!existing && (pareceLink(code) || !digitou)) {
      // código com cara de sorteado é link velho ou cortado, não nome novo:
      // "esse nome tá livre" ali faria a pessoa criar um evento fantasma
      const [titulo, desc, ok] = pareceLink(code)
        ? [
            diz`Não achei "${esc(code)}"`,
            diz('esse link não abre evento nenhum. confere com quem te mandou.'),
            diz('criar mesmo assim'),
          ]
        : [
            diz`Criar "${esc(code)}"?`,
            diz('esse nome tá livre. o link ganha um código sorteado, à prova de enxerido.'),
            diz('criar'),
          ];
      if (!(await ask(titulo, desc, ok))) throw new Error(diz('beleza, não criei nada.'));
    }
    if (!existing) {
      // código curto ("churras") se adivinha testando o hash direto no banco: o evento novo ganha um código
      // sorteado ("k7f3q9"), e o nome da tela continua "churras"
      const nome = code;
      criou = true;
      code = codigoNovo();
      id = await sha(code);
      await apiPut(id, fresh(nome)).catch(() => {
        throw new Error(ENGASGOU);
      });
    }
    // a sala que acabou de vir vai junto: baixar de novo no openGroup era mais uma ida e volta antes da nota
    await openGroup(code, id, criou ? null : existing);
    // evento recém-criado já abre na lista de gente; fechou, cai na nota pedindo o "quem é você?"
    if (criou && groupId === id && !state.people.length) {
      const de = turma && meusEventos().find((e) => e.id === turma && e.snap && e.snap.people.length);
      if (de) showTurma(de);
      else showSetup();
    }
  }
  /** tira o carregando: a nota sai da impressora a partir da altura dele (o --alto do style.css). Uma vez por abrir */
  function imprime() {
    const app = $('#app');
    if (!app.classList.contains('loading')) return;
    app.style.setProperty('--alto', `${app.offsetHeight}px`);
    app.classList.remove('loading');
  }
  /** `baixada` é a sala que o enterRoom acabou de trazer do banco: quem abre pelo link do zap no 3G esperava três
   *  GETs da sala inteira, dois em série, antes da nota (#437) */
  async function openGroup(code, id, baixada = null) {
    // o código fica no endereço: copiar a URL da barra já manda o evento
    // (sem o &quem=: a barra copiada não pode mandar o próximo entrar como outra pessoa)
    if (code && location.search !== '?evento=' + encodeURIComponent(code))
      history.replaceState(null, '', location.pathname + '?evento=' + encodeURIComponent(code) + location.hash);
    roomName = code;
    groupId = id;
    if (code)
      mexe(roomKey(id), (o) => {
        o.code = code;
        o.openedAt = Date.now();
        delete o.hidden;
      }); // entrou de novo, volta pra lista
    {
      const r = room();
      me = typeof r.me === 'string' ? r.me : null;
      lastSeen = +r.lastSeen || 0;
      porSubir = lePorSubir(r.unsentPays);
    }
    donoMemo = null;
    meusIds = new Set(
      meusEventos()
        .filter((e) => e.id !== id && e.me)
        .map((e) => /** @type {string} */ (e.me)),
    );
    showAll = false;
    showGone = false;
    $('#app').classList.add('loading');
    $('#app').classList.remove('nospin');
    pixKeys = {};
    pixReady = false;
    rearmaAnims();
    // o evento que o aparelho já tem aparece na hora, e o banco atualiza por cima quando chegar: esperar por ele
    // encolhia a nota pro carregando a cada abrir, e o fundo escuro piscava na tela
    state = cacheLoad();
    if (state) {
      render();
      imprime();
    }
    closeOverlay();
    setStatus(diz('Carregando…'));
    // o aparelho tem o que o banco não tem (gasto anotado sem rede, o nome que faltava) ou o banco não veio:
    // aí o sync roda já; senão a sala acabou de chegar e o primeiro sync é o do poll
    let sobe = true;
    try {
      const remote = baixada || (await apiGet(id));
      // abriu outro evento enquanto este baixava: quem termina é o openGroup dele (#479)
      if (groupId !== id) return;
      const avisa = junta(remote);
      if (!state.name && code) {
        state.name = code;
        state.updatedAt = Date.now();
      }
      sobe = canon(state) !== canon(remote);
      cacheSave();
      render();
      avisa();
      sincronizou(); // com a hora já aqui: o primeiro sync é o do poll, e o rodapé ficava 6 s sem ela
    } catch (e) {
      if (groupId !== id) return;
      if (e.notFound) return showLost();
      if (!state) {
        state = fresh(code);
        render();
      }
      setStatus(diz`Offline · ${SEM_REDE}`, true);
    }
    imprime();
    // o link veio com &quem=: o aparelho que ainda não é ninguém no evento já entra como essa pessoa
    const quem = quemDoLink;
    quemDoLink = null;
    if (!me && quem && state.people.some((p) => p.id === quem)) souEu(quem);
    // sem o &quem=, o aparelho que já sabe quem eu sou (o palpite) entra como essa pessoa: perguntar o que ele
    // já sabe era o cabeçalho e a nota fazendo a mesma pergunta. O "Sou Fulano" do topo troca num toque
    else if (!temMe()) {
      const sug = palpite();
      if (sug && sug.certo) souEu(sug.p.id);
      else if (sug) perguntaSeSou(sug.p);
    }
    // ninguém é interrompido na chegada: sem palpite, a tela de estreia e o "quem é você?"
    // esperam o toque no botão do cabeçalho
    // o aviso do mêsversário da dívida abre já no cobrar de quem deve (se ainda deve)
    const cobrar = cobraDoAviso;
    cobraDoAviso = null;
    const divida = cobrar && temMe() && settlements(balances()).find((t) => t.from === cobrar && t.to === me);
    if (divida) cartaoDeCobrar(divida.from, divida.cents);
    startPolling();
    if (sobe) sync();
    else avisaPagos(); // o que o sync faria com a sala nova
    loadPixKeys();
  }
  function showQuitado(to, cents, parcial = false) {
    overlay(`<h2>${parcial ? diz('Pago!') : diz('Quitado!')}</h2>
      <p class="muted recado" style="margin-bottom:14px">${diz`avise ${nomeHtml(to)} pra não cobrar de novo`}</p>
      <button id="waAviso" class="big">${WA_SVG} ${diz('avisar no zap')}</button>
      <div class="c voltar"><button id="quitOk" class="ghost">${diz('fechar')}</button></div>`);
    const fecha = () => {
      closeOverlay();
      seguraRisco = false;
      render();
    }; // solta o risco da linha nova
    $('#quitOk').onclick = fecha;
    overlayCancel = fecha;
    $('#waAviso').onclick = () => {
      abreZap(`${diz`✅ ${nameOf(to)}, te paguei ${comSifrao(cents)} do *${evento()}* 👍`}\n${shareUrl(to, 'pago')}`);
      fecha();
    };
  }
  // o recado do perdão sai sorteado; o "deixa pra lá" é o preferido e vem em dobro
  /** @type {((n: string, v: string, ev: string) => string)[]} */
  const PERDOES = EN?.PERDOES || [
    (n, v, ev) => `🙏 ${n}, perdoei teus ${v} do *${ev}*. nome limpo no caderninho ✨`,
    (n, v, ev) => `🕊️ ${n}, deixa os ${v} do *${ev}* pra lá: dívida perdoada 💖`,
    (n, v, ev) => `🕊️ ${n}, deixa os ${v} do *${ev}* pra lá: dívida perdoada 💖`,
    (n, v, ev) => `💅 ${n}, por ${v} eu nem cobro. tá tudo certo no *${ev}*`,
    (n, v, ev) => `😇 ${n}, os ${v} do *${ev}* são presente meu 🎁`,
  ];
  /** depois do perdoar: o cartão oferece contar no zap pra quem devia @param {string} from @param {number} cents */
  function showPerdoado(from, cents) {
    overlay(`<h2>${diz('Perdoado!')}</h2>
      <p class="muted recado" style="margin-bottom:14px">${diz`Conta pra ${nomeHtml(from)}, senão paga de novo.`}</p>
      <button id="waAviso" class="big">${WA_SVG} ${diz('avisar no zap')}</button>
      <div class="c voltar"><button id="quitOk" class="ghost">${diz('fechar')}</button></div>`);
    const fecha = () => {
      closeOverlay();
      seguraRisco = false;
      render();
    };
    $('#quitOk').onclick = fecha;
    overlayCancel = fecha;
    $('#waAviso').onclick = () => {
      const frase = PERDOES[Math.floor(Math.random() * PERDOES.length)];
      abreZap(`${frase(nameOf(from), comSifrao(cents), evento())}\n${shareUrl(from, 'pago')}`);
      fecha();
    };
  }
  /** o endereço sem código é a lista de eventos (ou o cartão do código, pra quem nunca entrou em nenhum) */
  function leave() {
    location.href = location.pathname;
  }

  // #endregion
  // #region meus eventos
  // ---------- meus eventos (só deste aparelho: o banco não deixa listar nada) ----------
  /** @typedef {{ id: string, code: string, nome: string, at: number, me: string|null, snap: Room|null }} MeuEvento */
  /** os eventos que este aparelho já abriu, do último aberto pro mais antigo @returns {MeuEvento[]} */
  function meusEventos() {
    let ks = [];
    try {
      ks = Object.keys(localStorage);
    } catch {}
    return ks
      .filter((k) => k.startsWith(DEVICE + ':'))
      .map((k) => k.slice(DEVICE.length + 1))
      .filter((id) => /^[0-9a-f]{64}$/.test(id))
      .map((id) => ({ id, o: gaveta(roomKey(id)) }))
      .filter(({ o }) => typeof o.code === 'string' && o.code && o.code.length <= 100 && !o.hidden)
      .map(({ id, o }) => {
        const snap = clean(o.snapshot);
        return {
          id,
          code: o.code,
          nome: (snap && snap.name) || o.code,
          // a data e a ordem são da última mudança no evento (gasto, pagamento, gente), não de quando
          // foi aberto: só olhar não sobe o evento na lista
          at: Math.max((snap && snap.updatedAt) || 0, +o.changedAt || 0) || +o.openedAt || 0,
          me: okId(o.me) ? o.me : null,
          snap,
        };
      })
      .sort((a, b) => b.at - a.at);
  }
  /** o dono do aparelho: o nome que mais fui nos eventos daqui (sem acento, sem caixa) e em quantos. Empate
   *  não tem dono. Lê todas as cópias: guarda até eu trocar de pessoa ou de evento @type {{ nome: string, n: number } | null} */
  let donoMemo = null;
  function dono() {
    if (donoMemo) return donoMemo;
    /** @type {Map<string, { nome: string, n: number }>} */ const conta = new Map();
    for (const e of meusEventos()) {
      const p = e.me && e.snap && e.snap.people.find((x) => x.id === e.me);
      if (!p) continue;
      const k = buscaNome(p.name),
        c = conta.get(k) || { nome: p.name, n: 0 };
      c.n++;
      conta.set(k, c);
    }
    const [a, b] = [...conta.values()].sort((x, y) => y.n - x.n);
    return (donoMemo = !a || (b && b.n === a.n) ? { nome: '', n: 0 } : a);
  }
  const souDono = (nome = temMe() ? nameOf(me) : '') => !!nome && buscaNome(nome) === buscaNome(dono().nome);
  /** esquecer só esconde: apagar a gaveta levaria junto o tok do pix, e a chave travava */
  const esconde = (id) =>
    mexe(roomKey(id), (o) => {
      o.hidden = true;
    });
  /** dias de calendário de `at` até hoje (ontem é 1, mesmo que tenha sido há 2 horas) */
  function diasDesde(at) {
    const dia = (t) => new Date(new Date(t).toDateString()).getTime();
    return Math.round((dia(Date.now()) - dia(at)) / 86400000);
  }
  function quando(at) {
    if (!at) return '';
    const d = new Date(at),
      hoje = new Date(),
      dias = diasDesde(at);
    if (Date.now() - at < 3600000) return diz('agora');
    if (dias <= 0) return diz('hoje');
    if (dias === 1) return diz('ontem');
    if (dias < 7) return diz`há ${dias} dias`;
    const semanas = Math.round(dias / 7);
    if (dias < 35) return semanas === 1 ? diz('há 1 semana') : diz`há ${semanas} semanas`;
    const mes = d.toLocaleDateString(LOCALE, { month: 'long' });
    return d.getFullYear() === hoje.getFullYear() ? diz`em ${mes}` : diz`em ${mes} de ${d.getFullYear()}`;
  }
  /** a cópia do aparelho só sabe o que ele viu: a lista pergunta ao banco o updatedAt de cada evento
   * (um número por evento, nada de listar). O que mudou em outro aparelho vem inteiro (só esse evento)
   * e entra na cópia, senão o saldo da lista fica velho; aí redesenha a lista no lugar */
  function atualizaDatas(evs, comX, esquece) {
    let mudou = false;
    Promise.all(
      evs.map(async (e) => {
        try {
          const r = await noBanco(`${DB}/rooms/${e.id}/updatedAt.json`, { cache: 'no-store' });
          const v = r.ok ? await r.json() : null;
          if (typeof v !== 'number' || !(v > e.at) || v > Date.now() + 86400000) return;
          mexe(roomKey(e.id), (o) => {
            o.changedAt = v;
          });
          mudou = true;
          const rr = await noBanco(`${DB}/rooms/${e.id}.json`, { cache: 'no-store' });
          const remoto = rr.ok ? clean(await rr.json()) : null;
          // merge e não troca: a cópia pode ter algo anotado sem internet que o banco ainda não viu
          if (remoto)
            mexe(roomKey(e.id), (o) => {
              o.snapshot = merge(o.snapshot, remoto);
              if (o.unsentPays) semDobro(o.snapshot, remoto, (o.unsentPays = lePorSubir(o.unsentPays)));
            });
        } catch {}
      }),
    ).then(() => {
      if (mudou) atualizaBolinha();
      const caixa = $('#overlayBox .evs');
      if (!mudou || !caixa) return;
      const novos = meusEventos(),
        aberto = !!caixa.querySelector('details.antigos[open]');
      // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
      caixa.outerHTML = listaEventos(novos, comX);
      const extrato = $('#overlayBox .evtotal');
      // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
      if (extrato) extrato.outerHTML = extratoEventos(novos);
      const sub = $('#taglineGate');
      if (sub) sub.textContent = subtituloEventos(novos);
      if (aberto) $('#overlayBox details.antigos')?.setAttribute('open', '');
      ligaEventos(novos, esquece);
    });
  }
  // a ampulheta do evento parado, em pixel como o resto (o emoji destoava): 5×7, areia no tom fraco
  const AMPULHETA =
    '<svg class="ampulheta" viewBox="0 0 5 7" width="10" height="14" shape-rendering="crispEdges" role="img" aria-label="parado"><path fill="currentColor" d="M0 0h5v1H0zM0 1h1v1H0zM4 1h1v1H4zM1 2h1v1H1zM3 2h1v1H3zM2 3h1v1H2zM1 4h1v1H1zM3 4h1v1H3zM0 5h1v1H0zM4 5h1v1H4zM0 6h5v1H0z"/><path fill="var(--ink2)" d="M2 5h1v1H2z"/></svg>';
  /** o meu saldo num evento, contado da cópia do aparelho; null se não sei quem eu sou nele @param {MeuEvento} e @returns {number|null} */
  function saldoNo(e) {
    const eu = e.snap && e.me ? e.snap.people.find((p) => p.id === e.me) : null;
    return eu ? balances(e.snap).get(eu.id) || 0 : null;
  }
  /** o extrato da tela inicial, logo abaixo do título e acima de Meus eventos: a soma dos saldos (com dois eventos ou
   * mais, e se não der zero) e quanto já me pagaram, somando os pagamentos de todos os eventos (os quitados antigos
   * também; o perdão não é dinheiro e fica de fora). Sem nada pra mostrar, a caixa vem vazia e
   * some (o redesenho da lista acha ela pra trocar) @param {MeuEvento[]} evs */
  /** o subtítulo da tela de eventos, como o da nota: segue a soma do meu saldo em todos eles */
  function subtituloEventos(evs) {
    const saldos = evs.map(saldoNo).filter((b) => b !== null);
    return subtitulo(
      saldos.length > 0,
      saldos.reduce((a, b) => a + b, 0),
    );
  }
  function extratoEventos(evs) {
    const saldos = evs.map(saldoNo).filter((b) => b !== null),
      // um não desconta o outro: quem deve num evento e recebe noutro vê as duas contas
      devem = saldos.filter((b) => b > 0).reduce((a, b) => a + b, 0),
      devo = -saldos.filter((b) => b < 0).reduce((a, b) => a + b, 0);
    let recebi = 0;
    for (const e of evs)
      for (const x of e.snap && e.me ? e.snap.expenses : [])
        if (x.kind === 'payment' && !x.forgiven && x.among[0] === e.me && x.payer !== e.me) recebi += centavos(x);
    // o que importa é o que falta: me devem e eu devo ganham cor (no valor; o .pos e o .neg pintam o que tocam) e são maiores,
    // o já me pagaram fica miúdo na tinta fraca. Com um evento só, a conta dele já está na lista
    const conta = (l, c, cor = '') =>
      `<div class="row${cor ? ' forte' : ''}"><span class="l">${l}</span><span class="d"></span><span class="v${cor ? ' ' + cor : ''}">${comSifrao(c)}</span></div>`;
    const linhas = [
      saldos.length > 1 && devem ? conta(diz('me devem'), devem, 'pos') : '',
      saldos.length > 1 && devo ? conta(diz('eu devo'), devo, 'neg') : '',
      recebi ? conta(diz('já me pagaram'), recebi) : '',
    ].join('');
    // a régua de cima vem junto com as linhas: sem nada a somar, a caixa fica vazia e some
    return `<div class="evtotal">${linhas ? `<div class="hr"></div>${linhas}` : ''}</div>`;
  }
  /** cada evento com o meu saldo nele, contado da cópia do aparelho: abre sem internet. No evento parado
   * em que me devem, "parado há N dias" no lugar da data; com a lista cheia, os quites antigos, recolhidos no fim */
  function listaEventos(evs, comX) {
    /** @param {MeuEvento} e */
    const cartao = (e) => {
      const s = e.snap,
        eu = s && e.me ? s.people.find((p) => p.id === e.me) : null,
        b = saldoNo(e),
        dias = e.at ? diasDesde(e.at) : 0;
      let cls = 'ok',
        v = '—';
      if (b > 0) [cls, v] = ['pos', comSifrao(b)];
      else if (b < 0) [cls, v] = ['neg', comSifrao(b)];
      else if (b === 0) v = diz('quite');
      const n = s ? s.people.length : 0,
        sub = [eu ? diz`sou ${esc(eu.name)}` : '', n ? quantos(n) : ''].filter(Boolean).join(' · ');
      // parado e me devem: no lugar da data, há quanto tempo ninguém mexe (o valor já está em cima)
      const data =
        b > 0 && dias >= PARADO_DIAS
          ? `<span class="parado">${AMPULHETA}${diz`há ${dias} dias`}</span>`
          : `<span>${quando(e.at)}</span>`;
      return `<div class="ev${e.id === groupId ? ' aqui' : ''}" data-ev="${e.id}" role="button" tabindex="0">
        <div class="row"><span class="l">${esc(e.nome)}</span><span class="d"></span><span class="v ${cls}">${v}</span>${comX ? `<button class="ico x" data-esquece="${e.id}" title="${diz('esquecer')}" aria-label="${diz`esquecer o evento ${esc(e.nome)}`}">✕</button>` : ''}</div>
        <div class="sub"><span>${sub}</span>${data}</div></div>`;
    };
    // lista cheia: quite e parado há um dia desce pro fim, recolhido como os itens apagados; o evento aberto fica sempre à vista
    const antigo = (e) =>
      evs.length >= QUITADO_LISTA &&
      e.id !== groupId &&
      saldoNo(e) === 0 &&
      e.at &&
      Date.now() - e.at >= QUITADO_HORAS * 3600000;
    const antigos = evs.filter(antigo);
    return `<div class="evs">${evs
      .filter((e) => !antigo(e))
      .map(cartao)
      .join('')}${
      antigos.length
        ? `<details class="antigos"><summary>${antigos.length === 1 ? diz('1 quitado antigo') : diz`${antigos.length} quitados antigos`}</summary>${antigos.map(cartao).join('')}</details>`
        : ''
    }</div>`;
  }
  /** o ✕ da lista, no cartão do evento e na tela inicial: pergunta, tira só deste aparelho e volta pro
   * cartão de onde veio (esquecer o evento aberto é sair dele) @param {MeuEvento} e @param {() => void} volta */
  async function esqueceEvento(e, volta) {
    if (
      await ask(
        diz`Esquecer ${esc(e.nome)}?`,
        diz('some da lista só neste aparelho. você volta pelo link.'),
        diz('esquecer'),
        true,
      )
    ) {
      esconde(e.id);
      atualizaBolinha();
      atualizaCodigo();
      const desliga = desligaAviso(e.id);
      if (e.id === groupId) return desliga.then(leave);
    }
    volta();
  }
  /** a linha inteira abre o evento; o ✕ dela chama `esquece` @param {MeuEvento[]} evs @param {(e: MeuEvento) => void} [esquece] */
  function ligaEventos(evs, esquece) {
    const abre = (e) => {
      if (e.id === groupId) return closeOverlay();
      location.href = location.pathname + '?evento=' + encodeURIComponent(e.code);
    };
    for (const el of inputs('#overlayBox [data-ev]')) {
      const e = evs.find((x) => x.id === el.dataset.ev);
      if (!e) continue;
      el.onclick = (ev) => {
        const x = /** @type {Element} */ (ev.target).closest('[data-esquece]');
        if (x) {
          if (esquece) esquece(e);
          return;
        }
        abre(e);
      };
    }
  }

  /** a bolinha no ícone do app instalado: quantas linhas do acerto são minhas (devo ou recebo), somando os
   * eventos do aparelho. Só o número, nunca valor. Vai pro IndexedDB por evento, que o sw.js refaz o do
   * evento quando chega o push de pagamento. Navegador sem bolinha: nada */
  let bolinhaAntes = '';
  function atualizaBolinha() {
    if (!('setAppBadge' in navigator)) return;
    /** @type {Record<string, number>} */ const n = {},
      /** @type {Record<string, string>} */ quem = {};
    for (const e of meusEventos()) {
      const aqui = e.id === groupId && state,
        s = aqui ? state : e.snap,
        eu = aqui ? me : e.me;
      if (!s || !eu) continue;
      n[e.id] = settlements(balances(s), s).filter((t) => t.from === eu || t.to === eu).length;
      quem[e.id] = eu;
    }
    const k = JSON.stringify([n, quem]);
    if (k === bolinhaAntes) return;
    bolinhaAntes = k;
    const total = Object.values(n).reduce((a, b) => a + b, 0);
    (total ? navigator.setAppBadge(total) : navigator.clearAppBadge()).catch(() => {});
    avisosDb('readwrite', (st) => st.put({ sala: 'bolinha', n, eu: quem })).catch(() => {});
  }

  // #endregion
  // #region o código pessoal
  // ---------- o código pessoal (Meus eventos fora do app) ----------
  // um código só de leitura, pro widget do Claude ou pro MCP mostrar os eventos deste aparelho, quem me deve e o que eu
  // devo. O servidor (servidor/src/leitura.js) guarda quais eventos são e quem eu sou em cada um; o nome e a conta ele lê
  // no banco na hora. Entrou, saiu ou troquei de pessoa num evento: o atualizaCodigo() manda a lista nova
  /** @returns {{ code: string, tok: string, sent: string, at: number } | null} */
  const meuCodigo = () => {
    const c = device().readCode;
    return c && [c.code, c.tok].every((x) => typeof x === 'string' && /^[a-z0-9]{32}$/.test(x)) ? c : null;
  };
  /** os eventos que o código mostra: os que eu sei quem sou, sempre na mesma ordem (a da lista muda a cada gasto) */
  const listaDoCodigo = () =>
    meusEventos()
      .filter((e) => e.me)
      .slice(0, MAX_NO_CODIGO)
      .map((e) => ({ sala: e.id, me: e.me }))
      .sort((a, b) => (a.sala < b.sala ? -1 : 1));
  let mandandoCodigo = false;
  /** a lista mudou (ou faz um mês que foi): manda a nova. Calado: falhou, vai na próxima. A API grava pouco por dia, então
   * lista igual não vai */
  async function atualizaCodigo() {
    const c = meuCodigo();
    if (!c || mandandoCodigo) return;
    const eventos = listaDoCodigo(),
      sent = JSON.stringify(eventos);
    if (sent === c.sent && Date.now() - c.at < RENOVA_CODIGO_DIAS * 86400000) return;
    mandandoCodigo = true;
    try {
      const r = await postaApi('/leitura/guarda', { codigo: c.code, tok: c.tok, eventos });
      if (meuCodigo()?.code !== c.code) return; // cancelado (ou trocado) enquanto ia
      if (r.ok) setDevice('readCode', { ...c, sent, at: Date.now() });
      // venceu lá: sai daqui também. O que nasceu há pouco fica, que o servidor demora até um minuto pra ver ele
      else if (r.status === 404 && Date.now() - c.at > 86400000) setDevice('readCode', undefined);
    } catch {
    } finally {
      mandandoCodigo = false;
    }
  }
  /** o cartão do Meus eventos: cria, copia e cancela o código. Voltar é pra lista, de onde ele veio */
  function cartaoCodigo() {
    const c = meuCodigo();
    overlay(
      `<h2>${diz('Meu código')}</h2>${
        c
          ? `<p class="muted recado">${diz('mostra os eventos deste aparelho e quem te deve. guarda como senha.')}</p><code class="box" style="width:calc(16ch + 20px);margin:0 auto 14px">${esc(c.code)}</code><button id="codCopia" class="big">${diz('copiar código')}</button><div class="c voltar"><button id="codCancela" class="ghost" style="color:var(--red)">${diz('cancelar código')}</button></div>`
          : `<p class="muted recado">${diz('um código pra ver teus eventos e quem te deve fora daqui, como num widget do Claude.')}</p><p class="muted recado">${diz('ele só lê, mas quem tiver ele vê os nomes e os valores. pra funcionar, a lista dos teus eventos fica no nosso servidor.')}</p><button id="codCria" class="big">${diz('criar código')}</button>`
      }<div class="c voltar"><button id="cancelBtn" class="ghost">${diz('voltar')}</button></div>`,
    );
    overlayCancel = () => showGate();
    $('#cancelBtn').onclick = fechaPorFora;
    if ($('#codCria')) $('#codCria').onclick = criaCodigo;
    if ($('#codCancela')) $('#codCancela').onclick = cancelaCodigo;
    if ($('#codCopia'))
      $('#codCopia').onclick = () =>
        copia(c.code, diz('Código copiado'), diz('Meu código'), () => toast(diz('toque e segure pra copiar')));
  }
  async function criaCodigo() {
    const btn = $('#codCria'),
      eventos = listaDoCodigo(),
      novo = { code: sorteia(32), tok: sorteia(32), sent: JSON.stringify(eventos), at: Date.now() };
    btn.disabled = true;
    try {
      const r = await postaApi('/leitura/guarda', { codigo: novo.code, tok: novo.tok, eventos, novo: true });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setDevice('readCode', novo);
      // fechou o cartão enquanto criava: o código tá lá quando voltar
      if (btn.isConnected) cartaoCodigo();
    } catch {
      btn.disabled = false;
      toast(diz('Não deu pra criar o código agora'));
    }
  }
  async function cancelaCodigo() {
    const c = meuCodigo();
    const sim = await ask(
      diz('Cancelar o código?'),
      diz('quem usa ele, como o teu widget, para de ver teus eventos.'),
      diz('cancelar código'),
      true,
    );
    cartaoCodigo();
    if (!sim || !c) return;
    const btn = $('#codCancela');
    btn.disabled = true;
    try {
      const r = await postaApi('/leitura/apaga', { codigo: c.code, tok: c.tok });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setDevice('readCode', undefined);
      toast(diz('Código cancelado. Em até 1 minuto ele para de funcionar.'));
      if (btn.isConnected) cartaoCodigo();
    } catch {
      btn.disabled = false;
      toast(diz('Não deu pra cancelar agora. O código ainda vale.'));
    }
  }

  // #endregion
  // #region a digital
  // ---------- a digital (passkey, #168) ----------
  // protótipo atrás do DIGITAL. "guardar com a digital" cria uma passkey e manda pra API (servidor/src/digital.js)
  // a lista dos meus eventos, com quem sou eu em cada um; noutro aparelho, ou com o navegador limpo, "entrar com
  // a digital" assina o desafio da API e a lista volta pro Meus eventos. A passkey é das que o celular lembra
  // sozinho (resident key): entrar não pede nome nenhum. O rpId é o domínio do site (localhost na máquina).
  // O tok do pix fica de fora da lista, porque no servidor ele vira desvio de pagamento: ele sai da própria digital
  // (tokDaDigital, #257), e nada dele vai pra API
  (() => {
    const q = new URLSearchParams(location.search);
    if (q.has('digital')) setDevice('passkeyOn', q.get('digital') === '0' ? undefined : true);
  })();
  const temDigital = () =>
    (DIGITAL || emTeste() || device().passkeyOn === true) && 'PublicKeyCredential' in window && !!navigator.credentials;
  // a chave pix presa à digital (#257): com a digital ligada, o tok do pix sai da passkey (extensão PRF) em vez
  // do sorteio. Limpou o navegador, ou abriu noutro celular com a passkey sincronizada, a digital refaz o mesmo
  // tok e a chave volta a ser de quem cadastrou. Nada vai pra API: o banco segue conferindo o tok, como sempre
  /** o tok do pix de `pid` no evento `sala`, tirado da digital, e o id da passkey que deu ele; null sem PRF, sem
   *  passkey ou se a pessoa desistiu. A passkey do pix é uma só por aparelho, com nome próprio pra não se misturar
   *  com a da lista no seletor do celular: o id fica em `pixDigital` (false: a digital daqui não tem PRF).
   *  `cria` faz ela quando o aparelho ainda não tem, e o create já devolve o segredo, num toque só
   *  @param {string} sala @param {string} pid @param {boolean} cria
   *  @returns {Promise<{ tok: string, id: string } | null>} */
  async function tokDaDigital(sala, pid, cria) {
    const id = device().pixDigital;
    if (!temDigital() || id === false) return null;
    const rpId = location.hostname,
      desafio = () => crypto.getRandomValues(new Uint8Array(32)),
      // o sal é do evento e da pessoa: cada chave tem o seu tok, e um não abre a outra
      sal = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`tolisa:pix:${sala}:${pid}`)),
      prf = /** @type {any} */ ({ prf: { eval: { first: sal } } });
    /** @param {any} c */
    const saida = (c) => c && c.getClientExtensionResults().prf;
    try {
      /** @type {any} */ let c = null;
      if (typeof id !== 'string' && cria) {
        c = await navigator.credentials.create({
          publicKey: {
            challenge: desafio(),
            rp: { name: 'tô lisa', id: rpId },
            user: { id: desafio().slice(0, 16), name: 'tô lisa · chave pix', displayName: 'tô lisa · chave pix' },
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 },
              { type: 'public-key', alg: -257 },
            ],
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
            extensions: prf,
          },
        });
        // a digital daqui não tem PRF: não cria outra a cada chave, fica o sorteio de sempre
        if (!saida(c) || !saida(c).enabled) {
          setDevice('pixDigital', false);
          return null;
        }
      }
      // o create nem sempre devolve o segredo: aí pede, na passkey que acabou de nascer ou na que o aparelho já tem
      const qual = c ? c.rawId : typeof id === 'string' ? bytesDe(id) : null;
      if (!saida(c)?.results)
        c = await navigator.credentials.get({
          publicKey: {
            challenge: desafio(),
            rpId,
            userVerification: 'required',
            extensions: prf,
            ...(qual ? { allowCredentials: [{ type: 'public-key', id: qual }] } : {}),
          },
        });
      const s = saida(c)?.results?.first;
      if (!s) return null;
      const tok = [...new Uint8Array(s)]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 32);
      return { tok, id: b64De(c.rawId) };
    } catch {
      return null;
    }
  }
  let liberando = false; // o segundo toque não abre outra digital por cima da primeira
  /** "é minha": a chave cadastrada noutro aparelho (ou antes de limpar o navegador) volta pela digital. Regrava a
   *  mesma chave com o tok da digital: o banco só aceita se foi esse tok que cadastrou */
  async function liberaPix() {
    const sala = groupId,
      eu = me,
      chave = pixKeys[eu];
    if (liberando || !chave) return;
    liberando = true;
    try {
      const d = await tokDaDigital(sala, eu, false);
      if (!d) return toast('A digital não deu sinal. Tenta de novo?');
      const r = await gravaPix(sala, eu, chave, d.tok).catch(() => null);
      if (r && (r.status === 401 || r.status === 403)) return toast('Não foi essa digital que cadastrou a chave');
      if (!r || !r.ok) return toast('Não deu pra conferir a chave. Tenta de novo?');
      // só agora a passkey é a do pix: a escolhida no seletor podia ser outra
      setDevice('pixDigital', d.id);
      mexe(roomKey(sala), (o) => {
        (o.pixTokens ||= {})[eu] = d.tok;
      });
      if (groupId === sala && me === eu) showWho();
      toast('Liberado: a chave é tua de novo.');
    } finally {
      liberando = false;
    }
  }
  /** os bytes em base64url, sem o = do fim (o jeito do WebAuthn) @param {ArrayBuffer} buf */
  const b64De = (buf) =>
    btoa(String.fromCharCode(...new Uint8Array(buf)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  /** o menuzinho do título de Meus eventos: guardar só aparece com evento pra guardar */
  const menuDigital = (temEventos) =>
    `<div class="menuDigital hidden" id="evMenuBox" role="group" aria-label="digital">${temEventos ? `<a class="link" id="evCodigo" role="button" tabindex="0">${diz('meu código')}</a><a class="link" id="digGuarda" role="button" tabindex="0">guardar com a digital</a>` : ''}<a class="link" id="digEntra" role="button" tabindex="0">entrar com a digital</a></div>`;
  function ligaDigital() {
    const g = $('#digGuarda'),
      e = $('#digEntra'),
      c = $('#evCodigo');
    if (c) c.onclick = cartaoCodigo;
    const m = $('#evMenu');
    if (m)
      m.onclick = () => {
        const aberto = $('#evMenuBox').classList.toggle('hidden') === false;
        m.setAttribute('aria-expanded', String(aberto));
        m.classList.toggle('aberto', aberto);
      };
    if (g) g.onclick = guardaDigital;
    if (e) e.onclick = entraDigital;
  }
  /** o desafio vale uma vez e por pouco tempo: um pra cada toque */
  async function desafioDigital() {
    const r = await postaApi('/digital/desafio', {});
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return bytesDe((await r.json()).desafio);
  }
  /** o que a passkey assinou, do jeito que a API confere @param {Credential | null} c */
  const assinado = (c) => {
    const p = /** @type {PublicKeyCredential} */ (c),
      r = /** @type {AuthenticatorAssertionResponse} */ (p.response);
    return {
      id: p.id,
      dados: b64De(r.clientDataJSON),
      autenticador: b64De(r.authenticatorData),
      assinatura: b64De(r.signature),
    };
  };
  /** cancelou a digital (ou o tempo dela acabou): não é erro, é desistência */
  const desistiu = (e) => e && (e.name === 'NotAllowedError' || e.name === 'AbortError');
  let mexendoDigital = false;
  async function guardaDigital() {
    if (mexendoDigital) return;
    mexendoDigital = true;
    const eventos = meusEventos().map((e) => ({ code: e.code, me: e.me }));
    try {
      const rpId = location.hostname,
        challenge = await desafioDigital(),
        ja = device().passkeyId;
      /** @type {Record<string, any>} */ let corpo;
      if (typeof ja === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(ja))
        // este aparelho já guardou: a mesma passkey assina, e a lista nova se junta à de lá
        corpo = assinado(
          await navigator.credentials.get({
            publicKey: {
              challenge,
              rpId,
              allowCredentials: [{ type: 'public-key', id: bytesDe(ja) }],
              userVerification: 'required',
            },
          }),
        );
      else {
        const nome = typeof device().myName === 'string' && device().myName ? device().myName : 'eu',
          c = /** @type {PublicKeyCredential} */ (
            await navigator.credentials.create({
              publicKey: {
                challenge,
                rp: { id: rpId, name: 'tô lisa' },
                user: { id: crypto.getRandomValues(new Uint8Array(16)), name: nome, displayName: nome },
                pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
                authenticatorSelection: {
                  residentKey: 'required',
                  requireResidentKey: true,
                  userVerification: 'required',
                },
                attestation: 'none',
              },
            })
          ),
          r = /** @type {AuthenticatorAttestationResponse} */ (c.response),
          chave = r.getPublicKey();
        if (!chave || r.getPublicKeyAlgorithm() !== -7) return toast('Essa digital não serve aqui');
        corpo = {
          id: c.id,
          chave: b64De(chave),
          alg: -7,
          dados: b64De(r.clientDataJSON),
          autenticador: b64De(r.getAuthenticatorData()),
        };
      }
      const resp = await postaApi('/digital/guarda', { ...corpo, eventos });
      if (resp.status === 404) {
        setDevice('passkeyId', undefined);
        return toast('Essa digital se perdeu. Toca de novo que eu guardo numa nova.');
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      setDevice('passkeyId', corpo.id);
      toast(
        `Guardei ${eventos.length} ${eventos.length === 1 ? 'evento' : 'eventos'} na digital. Noutro celular, é só entrar com ela.`,
      );
    } catch (e) {
      toast(desistiu(e) ? 'Ficou pra depois' : 'Não deu pra guardar agora');
    } finally {
      mexendoDigital = false;
    }
  }
  async function entraDigital() {
    if (mexendoDigital) return;
    mexendoDigital = true;
    try {
      // sem allowCredentials: o celular mostra as passkeys do tô lisa que ele tem, sem perguntar nome
      const corpo = assinado(
        await navigator.credentials.get({
          publicKey: { challenge: await desafioDigital(), rpId: location.hostname, userVerification: 'required' },
        }),
      );
      const r = await postaApi('/digital/entra', corpo);
      if (r.status === 404) return toast('Nada guardado nessa digital ainda.');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const n = await restauraEventos((await r.json()).eventos);
      setDevice('passkeyId', corpo.id);
      showGate();
      toast(n ? `${n === 1 ? 'Voltou 1 evento' : `Voltaram ${n} eventos`} 🫰` : 'Nada guardado nessa digital ainda.');
    } catch (e) {
      toast(desistiu(e) ? 'Ficou pra depois' : 'Não deu pra entrar agora');
    } finally {
      mexendoDigital = false;
    }
  }
  /** a lista da API volta pras gavetas: código, quem sou eu (se o aparelho não sabia) e a cópia do evento, do
   * banco, pro nome e o saldo aparecerem já na lista. O que veio da API passa pelo mesmo crivo do resto */
  async function restauraEventos(lista) {
    const ok = (Array.isArray(lista) ? lista : []).filter(
      (e) => e && typeof e.code === 'string' && e.code.trim() && e.code.length <= 100,
    );
    await Promise.all(
      ok.map(async (e) => {
        const code = e.code.trim().toLowerCase(),
          id = await sha(code);
        mexe(roomKey(id), (o) => {
          o.code = code;
          delete o.hidden;
          if (!okId(o.me) && okId(e.me)) o.me = e.me;
          o.openedAt ??= Date.now();
        });
        try {
          const r = await noBanco(`${DB}/rooms/${id}.json`, { cache: 'no-store' }),
            remoto = r.ok ? clean(await r.json()) : null;
          if (remoto)
            mexe(roomKey(id), (o) => {
              o.snapshot = merge(o.snapshot, remoto);
            });
        } catch {}
      }),
    );
    atualizaBolinha();
    return ok.length;
  }

  // #endregion
  // #region botões
  // ---------- botões ----------
  $('#toggleAll').onclick = () => {
    showAll = !showAll;
    render();
  };
  $('#itemsHead').onclick = () => {
    const corpo = $('#itemsBody'),
      lista = $('#expenses');
    // tocou no meio do abre ou do fecha: parte da altura de agora
    const de = corpo.getBoundingClientRect().height,
      margem = parseFloat(getComputedStyle(corpo).marginTop);
    for (const a of corpo.getAnimations()) a.cancel();
    itemsOpen = !itemsOpen;
    if (itemsOpen) setDevice('itemsOpened', true);
    // só a lista muda: refazer a nota inteira (render) travava o toque no celular
    agendaConviteItens(temMe());
    renderItens();
    const anima = !semMovimento();
    // fechando, a lista fica na tela até a altura chegar a zero (o .fechando segura o display)
    corpo.classList.toggle('fechando', anima && !itemsOpen);
    // o leque é só do toque que abre (o style.css): tira no fim, senão o próximo render abria de novo
    corpo.classList.toggle('leque', itemsOpen && anima);
    // o marca-texto passa no que é novo depois que o leque assenta, e só no toque que abre
    corpo.classList.toggle('marcando', itemsOpen && anima);
    if (!anima) return;
    const caixa = corpo.getBoundingClientRect(),
      ate = itemsOpen ? caixa.height : 0;
    // a lista estica e encolhe só até o pé da tela: o que passa dele ninguém vê, e com muitos itens a altura
    // inteira corria centenas de pixels por quadro. Abrindo, o resto entra de uma vez fora da tela
    const tela = Math.max(0, innerHeight - caixa.top);
    const px = (h) => `${Math.min(h, tela)}px`;
    const mt = getComputedStyle(corpo).marginTop;
    // sumida de vez (display:none), a margem da linha e a da régua de baixo viram uma só; com altura zero ainda
    // sobra a soma das duas. A margem da lista desconta a diferença, senão o fim do fecha dava um pulinho
    const regua = /** @type {HTMLElement} */ (corpo.nextElementSibling),
      classes = corpo.className;
    corpo.className = 'hidden';
    const yFechada = regua.getBoundingClientRect().top;
    corpo.className = 'hidden fechando';
    corpo.style.cssText = 'height:0;margin-top:0';
    const junta = `${yFechada - regua.getBoundingClientRect().top}px`;
    corpo.style.cssText = '';
    corpo.className = classes;
    const desde = de ? `${margem}px` : junta;
    corpo.animate(
      { height: [px(de), px(ate)], marginTop: [desde, itemsOpen ? mt : junta] },
      { duration: 400, easing: 'cubic-bezier(.3,.6,.4,1)' },
    ).onfinish = () => corpo.classList.remove('fechando');
    if (!itemsOpen) return;
    // cada linha sai do topo da lista: mede onde ela fica, antes do leque começar. Só as que caem na tela
    const y0 = lista.getBoundingClientRect().top;
    for (const l of /** @type {HTMLElement[]} */ ([...lista.children])) {
      const y = l.getBoundingClientRect().top;
      l.classList.toggle('vem', y < innerHeight);
      l.style.setProperty('--topo', `${y - y0}px`);
    }
    setTimeout(() => corpo.classList.remove('leque'), 700);
    setTimeout(() => corpo.classList.remove('marcando'), 1200);
  };
  /** @type {HTMLElement | null} */
  let sheetDeQuem = null;
  const openSheet = () => {
    if ($('#sheet').classList.contains('hidden'))
      sheetDeQuem = /** @type {HTMLElement | null} */ (document.activeElement);
    $('#sheet').classList.remove('hidden');
    $('#amount').focus();
  };
  const limpaForm = () => {
    // quem pagou fica de um anotar pro outro, mas o da edição não: volta pra mim
    if (editando) /** @type {HTMLSelectElement} */ ($('#payer')).value = me;
    editando = null;
    $('#desc').value = '';
    $('#amount').value = '';
    splitMode = 'equal';
    $('#splitChips').innerHTML = '';
    $('#sharesBox').innerHTML = '';
    delete $('#sharesBox').dataset.k;
    $('#sheet h2').textContent = 'Anotar';
    $('#expenseForm button.big').textContent = 'Anotar';
  };
  // fechar no meio de uma edição joga ela fora: o próximo anotar começa limpo
  const closeSheet = () => {
    $('#sheet').classList.add('hidden');
    if (editando) {
      limpaForm();
      render();
    }
    const de = sheetDeQuem;
    sheetDeQuem = null;
    voltaFoco(de);
  };
  /** o anotar abre com o item preenchido; salvar troca ele por um novo no mesmo lugar */
  function editaItem(e) {
    limpaForm();
    editando = e.id;
    render();
    $('#amount').value = reais(centavos(e));
    $('#desc').value = e.desc;
    $('#payer').value = e.payer;
    for (const c of inputs('#splitChips input[type=checkbox]')) {
      c.checked = e.among.includes(c.value);
      c.closest('.chip').classList.toggle('on', c.checked);
    }
    // o igual com o centavo girado também tem `shares`, mas volta na aba igual
    const partes = !ehIgual(e);
    splitMode = partes ? 'custom' : 'equal';
    updateHint();
    if (partes) {
      for (const i of inputs('#sharesBox input[data-share]')) i.value = reais(e.shares[i.dataset.share] || 0);
      atualizaFalta();
    }
    $('#sheet h2').textContent = 'Editar';
    $('#expenseForm button.big').textContent = 'Salvar';
    openSheet();
  }
  /** o item sai da conta e fica riscado na lista com quem apagou; `to` é quem tomou o lugar dele */
  const apagaItem = (e, to) => {
    state.expenses = state.expenses.filter((x) => x.id !== e.id);
    state.deleted.push(e.id);
    state.gone.push({
      id: e.id,
      desc: e.desc,
      amount: e.amount,
      at: e.at,
      by: me ? nameOf(me) : '',
      ...(me ? { byId: me } : {}),
      goneAt: Date.now(),
      ...(to ? { to } : {}),
    });
  };
  // a nota subindo passa por baixo do ✎ e do zap: cada um fica meio transparente quando
  // o texto chega nele, não os dois de uma vez. O de baixo é alcançado primeiro. A régua é
  // o começo do conteúdo logo abaixo do cabeçalho (a régua dele é invisível e não tem altura)
  const vaza = () => {
    let el = /** @type {HTMLElement} */ ($('#app > .hr'));
    for (let x = el.nextElementSibling; x; x = x.nextElementSibling)
      if (/** @type {HTMLElement} */ (x).offsetHeight) {
        el = /** @type {HTMLElement} */ (x);
        break;
      }
    const corte = el.getBoundingClientRect().top;
    for (const b of [$('#fab'), $('#waBtn')]) {
      const r = b.getBoundingClientRect();
      b.classList.toggle('vaza', r.height > 0 && corte < r.bottom);
    }
  };
  addEventListener('scroll', vaza, { passive: true });
  addEventListener('resize', vaza);
  new ResizeObserver(vaza).observe($('#app'));
  $('#fab').onclick = () => {
    setDevice('fabTaps', (+device().fabTaps || 0) + 1);
    if (!state.people.length) return toast(diz('Põe a galera primeiro'));
    openSheet();
    convidaInstalar();
  };
  $('#sheetClose').onclick = closeSheet;
  // o que não é <button> mas faz papel de um (role="button": os a.link, as linhas da lista) é botão
  // pra quem usa teclado também: Enter e Espaço fazem o mesmo que o toque
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const el = /** @type {HTMLElement} */ (ev.target);
    if (!el.matches?.('[role="button"]')) return;
    ev.preventDefault();
    el.click();
  });
  // Esc fecha o que tá por cima: o cartão primeiro, depois o anotar
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || ev.defaultPrevented) return;
    if (!semCartao()) fechaPorFora();
    else if (!$('#sheet').classList.contains('hidden')) closeSheet();
    else return;
    ev.preventDefault();
  });
  $('#sheet').addEventListener('click', (ev) => {
    if (ev.target.id === 'sheet') closeSheet();
  });
  /** o gasto que parece o mesmo: mesmo valor e mesmo pagante, anotado há pouco. No rolê, quem pagou
   *  e quem tava com o celular na mão anotam o mesmo Uber @param {Expense} exp */
  const jaAnotado = (exp) =>
    state.expenses
      .filter(
        (x) =>
          !x.kind && x.payer === exp.payer && centavos(x) === centavos(exp) && exp.at - x.at < JA_ANOTADO_H * 3600000,
      )
      .pop();
  /** "há 3 min", pro cartão do já anotado */
  const ha = (at) => {
    const min = Math.round((Date.now() - at) / 60000);
    return min < 1 ? diz('agora') : min < 60 ? diz`há ${min} min` : diz`há ${Math.round(min / 60)} h`;
  };
  let conferindo = false; // o anotar espera o banco: o segundo toque no botão não anota de novo
  $('#expenseForm').onsubmit = async (ev) => {
    ev.preventDefault();
    if (conferindo) return;
    const among = inputs('#splitChips input:checked').map((i) => i.value);
    const total = lerCentavos($('#amount').value);
    if (!state.people.length) return toast(diz('Põe a galera primeiro'));
    if (!among.length) return toast(diz('Quem divide esse?'));
    if (among.length > RACHA_MAX) return toast(diz`Dá pra dividir entre até ${RACHA_MAX} pessoas`);
    if (!(total > 0)) return toast(diz('Põe quanto foi'));
    const exp = {
      id: uid(),
      desc: $('#desc').value.trim(),
      amount: total / 100,
      payer: $('#payer').value,
      among,
      at: Date.now(),
      by: me ? nameOf(me) : undefined,
      byId: me || undefined,
    };
    if (splitMode === 'custom') {
      const sh = customShares();
      const sum = among.reduce((a, id) => a + (sh[id] || 0), 0);
      if (sum !== total)
        return toast(
          sum < total
            ? diz`Faltam ${comSifrao(total - sum)} nas partes`
            : diz`Sobram ${comSifrao(sum - total)} nas partes`,
        );
      exp.shares = {};
      for (const id of among) exp.shares[id] = sh[id] || 0;
    }
    const velho = editando && state.expenses.find((x) => x.id === editando);
    if (splitMode !== 'custom' && total % among.length) {
      const sh = sharesDoIgual(velho || undefined, exp, velho ? state.expenses.indexOf(velho) : state.expenses.length);
      if (sh) exp.shares = sh;
    }
    // edição não pergunta. Antes de perguntar, o banco: o outro aparelho pode ter acabado de anotar
    if (!editando) {
      // o banco tem prazo: com a rede engasgada, confere com o que já chegou e anota (o sync mescla depois)
      const botao = /** @type {HTMLButtonElement} */ ($('#expenseForm button.big'));
      conferindo = true;
      botao.disabled = true;
      botao.textContent = diz('conferindo…');
      const sala = groupId;
      await Promise.race([syncFresco(), new Promise((r) => setTimeout(r, 1500))]);
      conferindo = false;
      botao.disabled = false;
      botao.textContent = diz('Anotar');
      if ($('#sheet').classList.contains('hidden')) return; // fechou o anotar enquanto conferia: desistiu
      if (groupId !== sala) return; // trocou de evento enquanto conferia: o gasto era do outro (#479)
      const ja = jaAnotado(exp);
      if (ja) {
        const autor = autorNome(ja) ? `, ${diz`anotado por ${autorHtml(ja)}`}` : '';
        const desc = ja.desc ? `${esc(ja.desc)} · ` : '';
        const mesmo = await ask(
          diz('Já anotaram?'),
          `${desc}${comSifrao(centavos(ja))} · ${diz`${nomeHtml(ja.payer)} pagou`}${autor} ${ha(ja.at)}`,
          diz('anotar mesmo assim'),
        );
        if (!mesmo) return;
      }
      exp.at = Date.now();
    }
    if (velho) {
      exp.at = velho.at;
      // quem editou fica no rastro da edição; o item segue de quem anotou
      exp.by = velho.by;
      exp.byId = velho.byId;
      apagaItem(velho, exp.id);
    } else aAvisar.add(exp.id); // gasto novo: quem divide fica sabendo no celular (editar não avisa)
    state.expenses.push(exp);
    state.expenses.sort((x, y) => x.at - y.at);
    limpaForm();
    itemsOpen = true;
    closeSheet();
    commit();
    toast(velho ? diz('Editado!') : diz('Anotado!'));
  };
  $('#payer').onchange = updateHint;
  // o dedo não tem hover: o toque no ✔ e no copiar pix preenche o botão e volta.
  // Na captura, pra pegar o toque mesmo que alguém pare o evento no caminho
  document.addEventListener(
    'pointerdown',
    (ev) => {
      if (ev.pointerType === 'mouse') return; // no mouse quem responde é o hover
      const b = /** @type {HTMLElement|null} */ (
        /** @type {HTMLElement} */ (ev.target).closest('#mineRows .dupla > button.ico')
      );
      if (!b) return;
      anim.tocouOk = true;
      b.classList.remove('pisca');
      // a piscada é montada com `animation-delay` inline, e declaração inline vence a
      // folha: sem tirar o atraso, o toque nascia adiantado (a piscada correndo) ou
      // parado no primeiro quadro pelo tempo do atraso que sobrou
      b.style.removeProperty('animation-delay');
      b.classList.remove('brota');
      // tocar de novo antes da anterior acabar recomeça a animação
      b.classList.remove('tocou');
      void b.offsetWidth;
      b.classList.add('tocou');
      b.addEventListener('animationend', () => b.classList.remove('tocou'), { once: true });
    },
    true,
  );
  // #endregion
  // #region cliques
  // ---------- cliques ----------
  // cada botão diz o que é num data-* (ou num id), e esta lista diz o que cada um faz.
  // Um clique só no document atende a página toda, inclusive o que o render() refaz.
  const achaGasto = (id) => state.expenses.find((x) => x.id === id);
  /** copia pro clipboard; sem permissão, mostra o texto num cartão pra copiar na mão
   * (ou onde `naMao` mandar, quando o cartão aberto não pode sumir) */
  const copia = (texto, recado, titulo, naMao = () => showCopy(titulo, texto)) =>
    navigator.clipboard.writeText(texto).then(() => toast(recado), naMao);
  /** abre ou fecha os detalhes de um item (quem pagou, como dividiu, editar) */
  const abreItem = (it) => {
    const id = it.dataset.item;
    openItems.has(id) ? openItems.delete(id) : openItems.add(id);
    it.classList.toggle('open');
  };
  function copiaPix(el) {
    const [to, cents] = el.dataset.pix.split('|');
    const texto = pixCode(pixKeys[to], nameOf(to), +cents);
    // o da linha copia e já abre o Quitar? dela: quem volta do app do banco acha o quitei esperando, sem caçar o ✔
    const paguei = el.id === 'quitaPix' ? null : el.closest('.dupla')?.querySelector('[data-settle]');
    if (paguei) quita(/** @type {HTMLElement} */ (paguei));
    // no Quitar? o cartão fica aberto: sem clipboard, o código aparece ali embaixo do botão
    const noQuitar =
      el.id === 'quitaPix' || paguei
        ? // eslint-disable-next-line no-unsanitized/method -- html do app; o que vem do banco passou por esc()
          () => $('#quitaPix')?.insertAdjacentHTML('afterend', pixNaMao(texto))
        : undefined;
    copia(texto, 'Pix copiado. Cola no app do banco.', 'Pix copia e cola', noQuitar);
  }
  const pixNaMao = (texto) => {
    $('#quitaPixCode')?.remove();
    return `<code id="quitaPixCode" class="box">${esc(texto)}</code>`;
  };
  // desfazer é escondido: três toques seguidos no carimbo. Guarda o id, não o elemento,
  // porque o render do sync troca o carimbo no meio dos toques
  let toques = { id: '', n: 0, at: 0 };
  function tocaCarimbo(el) {
    const agora = Date.now();
    if (toques.id !== el.dataset.undo || agora - toques.at > 600) toques = { id: el.dataset.undo, n: 0, at: 0 };
    toques.n++;
    toques.at = agora;
    if (toques.n < 3) return;
    toques = { id: '', n: 0, at: 0 };
    desfazPagamento(el);
  }
  async function desfazPagamento(el) {
    const e = achaGasto(el.dataset.undo);
    if (!e) return;
    const certeza = await ask(
      e.forgiven ? diz('Desfazer o perdão?') : diz('Desfazer o pagamento?'),
      `${nomeHtml(e.payer)} → ${nomeHtml(e.among[0])} · ${comSifrao(centavos(e))}`,
      diz('desfazer'),
    );
    if (!certeza) return;
    // não é apagaItem(): pagamento desfeito não vai pra lista de itens apagados
    state.expenses = state.expenses.filter((x) => x.id !== e.id);
    state.deleted.push(e.id);
    anim.riscos.delete(e.id);
    commit();
    toast(diz('Desfeito'));
  }
  /** o perdoar só aparece pra dívida pequena que já passou um dia sem ser paga: no mesmo dia ainda é cedo
   *  @param {string} from @param {number} cents */
  const perdoavel = (from, cents) => cents < PERDOA_ATE && idadeDaDivida(from).dias >= 1;
  /** a caixa do valor nos cartões do paguei e do recebi, na máscara do anotar: vem com o total e aceita menos
   *  @param {number} cents @param {string} rotulo */
  const caixaDoValor = (cents, rotulo) =>
    `<label class="quitaValor">${CURRENCY}<input id="quitaValor" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" placeholder="${diz('0,00')}" value="${reais(cents)}" aria-label="${rotulo}"></label>`;
  /** liga a caixa: o que se digita entra na frase do cartão, e sem valor o botão não vale
   *  @param {number} total @param {(cents: number, parte: boolean) => void} muda recebe cada valor, e se é só uma parte */
  function ligaValor(total, muda) {
    const cx = /** @type {HTMLInputElement} */ ($('#quitaValor'));
    // o sublinhado é da linha toda (R$ + valor): a caixa cresce com o que tem dentro, e fica tudo no meio
    const ajusta = () => {
      const cents = +cx.value.replace(/\D/g, '');
      cx.style.width = Math.max(cx.value.length, 4) + 'ch';
      $('#quitaFrase').textContent = comSifrao(cents);
      /** @type {HTMLButtonElement} */ ($('#okBtn')).disabled = !cents;
      muda(cents, cents > 0 && cents < total);
    };
    ajusta();
    cx.addEventListener('input', ajusta);
    cx.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') $('#okBtn').click(); // desligado, o botão não faz nada
    });
  }
  /** o cartão do recebi: "recebi" dá baixa no que chegou, tudo ou uma parte, e o perdoar (quando dá) fica ali dentro, um
   *  passo atrás da linha. Perdoar é a dívida inteira: com menos que isso na caixa, ele some
   *  @param {string} from @param {number} total @returns {Promise<{ modo: 'recebi'|'perdoa', cents: number } | null>} */
  async function perguntaRecebi(from, total) {
    const perdoa = perdoavel(from, total)
      ? `<button id="perdoaBtn" class="ico" title="${diz('perdoar a dívida')}">${diz('🙏🏽 perdoar')}</button>`
      : '';
    let perdoou = false,
      cents = total;
    const p = ask(
      diz('Recebeu?'),
      `${diz`${nomeHtml(from)} te pagou ${'<b id="quitaFrase" style="color:var(--green)"></b>'}`}${caixaDoValor(total, diz('quanto recebeu'))}${perdoa}`,
      diz('recebi'),
    );
    const bt = $('#perdoaBtn');
    ligaValor(total, (c) => {
      cents = c;
      if (bt) bt.classList.toggle('hidden', c < total);
    });
    if (bt)
      bt.onclick = () => {
        perdoou = true;
        $('#okBtn').click();
      };
    if (!(await p)) return null;
    return perdoou ? { modo: 'perdoa', cents: total } : { modo: 'recebi', cents };
  }
  /** põe o pagamento na nota, sem subir (quem chama dá o commit): até `cents`, e só o que ainda falta desta dupla
   *  @param {string} from @param {string} to @param {number} cents @param {boolean} perdoa
   *  @returns {Promise<{ cents: number, parcial: boolean } | null | false>} null quando já não falta nada, false
   *  quando trocou de evento no meio (o pagamento era do outro, #479) */
  async function marcaPago(from, to, cents, perdoa) {
    // a nota pode estar velha: o outro lado pode já ter marcado do aparelho dele. Baixa o banco
    // e grava só o que ainda falta, senão o pagamento entra duas vezes e a dívida vira ao contrário
    const sala = groupId;
    await syncFresco();
    if (groupId !== sala) return false;
    // o que falta é o desta dupla, não o saldo de cada um: quem deve pra duas pessoas segue
    // devendo pra outra depois de pagar esta
    const t = settlements(balances()).find((x) => x.from === from && x.to === to);
    if (!t || !cents) return null;
    cents = Math.min(cents, t.cents);
    const id = uid();
    aAvisar.add(id);
    // o outro lado pode marcar enquanto este sobe: o sync confere de novo com isto (semDobro)
    porSubir[id] = {
      owed: t.cents,
      seen: state.expenses.filter((e) => mesmaDupla(e, from, to)).map((e) => e.id),
    };
    guardaPorSubir();
    state.expenses.push({
      id,
      kind: 'payment',
      desc: 'Pagamento',
      amount: cents / 100,
      payer: from,
      among: [to],
      at: Date.now(),
      by: me ? nameOf(me) : undefined,
      byId: me || undefined,
      forgiven: perdoa || undefined,
    });
    // pagou só uma parte: o resto segue na nota, então ainda não é quitado
    return { cents, parcial: cents < t.cents };
  }
  /** o ✔ paguei de quem deve, e o 💰 recebi de quem recebe (que também perdoa): todos viram um
   *  gasto do tipo 'payment' de quem deve pra quem recebe; o perdão leva `forgiven` */
  async function quita(el) {
    const [from, to, cs] = (el.dataset.recebi || el.dataset.settle).split('|');
    let cents = +cs;
    // o confete sai do botão: mede antes do cartão abrir por cima
    const r = el.getBoundingClientRect();
    // quem paga escolhe quanto: "te mando 50 agora e o resto sexta". Vem com o total, na máscara do anotar
    // quitar é pagar tudo: com menos que o total, o cartão vira "pagar"
    const total = cents;
    // com a chave de quem recebe, o pix sai do próprio cartão com o valor digitado (a linha copia o total)
    const pergunta = () => {
      const pix =
        pixReady && pixKeys[to]
          ? `<button id="quitaPix" class="ico" data-pix="${to}|${cents}">${PIX_SVG} copiar pix de <span>${comSifrao(cents)}</span></button>`
          : '';
      const p = ask(
        diz('Quitar?'),
        `${diz`${nomeHtml(from)} pagou ${'<b id="quitaFrase" style="color:var(--green)"></b>'} pra ${nomeHtml(to)}`}${caixaDoValor(cents, diz('quanto pagou'))}${pix}`,
        diz('quitei'),
      );
      // no computador o app do banco tá no outro aparelho: o QR leva o mesmo código do copiar, e segue o valor digitado
      if (pix && matchMedia('(pointer: fine)').matches)
        $('#quitaPix').insertAdjacentHTML('afterend', '<div id="quitaQr" class="qr"></div>');
      ligaValor(total, (c, parte) => {
        cents = c;
        $('#overlayBox h2').textContent = parte ? diz('Pagar?') : diz('Quitar?');
        $('#okBtn').textContent = parte ? diz('paguei') : diz('quitei');
        const bt = /** @type {HTMLButtonElement|null} */ ($('#quitaPix'));
        if (!bt) return;
        // o pix não passa da dívida da dupla: o quitei também só grava até ela
        const noPix = Math.min(cents, total);
        bt.dataset.pix = `${to}|${noPix}`;
        bt.disabled = !noPix;
        bt.querySelector('span').textContent = comSifrao(noPix);
        $('#quitaPixCode')?.remove();
        const qr = $('#quitaQr'),
          chave = pixKeys[to];
        // eslint-disable-next-line no-unsanitized/property -- o svg do qrSvg (qr.js), só retângulos
        if (qr) qr.innerHTML = noPix && chave ? qrSvg(pixCode(chave, nameOf(to), noPix), 'QR do pix') : '';
      });
      return p;
    };
    /** @type {'paguei'|'recebi'|'perdoa'} */
    let modo = 'paguei';
    if (el.dataset.recebi) {
      const resposta = await perguntaRecebi(from, total);
      if (!resposta) return;
      ({ modo, cents } = resposta);
    } else if (!(await pergunta())) return;
    const pago = await marcaPago(from, to, cents, modo === 'perdoa');
    if (pago === false) return;
    if (!pago) return toast(diz('Já tá quitado'));
    cents = pago.cents;
    if (modo === 'recebi') {
      // quem recebe não tem quem avisar no zap: quem devia fica sabendo pelo aviso
      commit();
      festa(r.left + r.width / 2, r.top + r.height / 2);
      toast(diz('Recebido! 🎉'));
      return;
    }
    if (modo === 'perdoa') {
      // o perdão a gente conta: o cartão oferece o zap, com uma das frases do perdão
      seguraRisco = true;
      commit();
      showPerdoado(from, cents);
      return;
    }
    seguraRisco = true;
    commit();
    festa(r.left + r.width / 2, r.top + r.height / 2);
    toast(pago.parcial ? diz('Pago! 🎉') : diz('Quitado! 🎉'));
    showQuitado(to, cents, pago.parcial);
  }
  async function excluiGasto(el) {
    const e = achaGasto(el.dataset.delExpense);
    if (!e) return;
    const titulo = e.desc ? diz`Apagar ${esc(e.desc)}?` : diz('Apagar esse item?');
    if (!(await ask(titulo, comSifrao(centavos(e)), diz('apagar')))) return;
    apagaItem(e);
    commit();
  }
  /** as abas "igual" e "partes diferentes" do anotar */
  function escolheAba(el) {
    const modo = el.dataset.modo === 'custom' ? 'custom' : 'equal';
    if (modo !== splitMode) trocaAba(modo);
  }
  const faltaNasPartes = () => totalDigitado() - Object.values(customShares()).reduce((a, b) => a + b, 0);
  /** "o resto": joga na linha o que falta pra fechar */
  function poeResto(el) {
    const i = /** @type {HTMLInputElement} */ ($(`#sharesBox input[data-share="${el.dataset.resto}"]`));
    const r = faltaNasPartes();
    if (i && r > 0) {
      i.value = reais(r);
      atualizaFalta();
    }
  }
  /** "dividir o resto igual": reparte o que falta entre as linhas vazias */
  function divideResto() {
    const vazios = inputs('#sharesBox input[data-share]').filter((i) => !lerCentavos(i.value));
    const r = faltaNasPartes();
    if (!vazios.length || r <= 0) return;
    const o = shares(
      r,
      vazios.map((i) => i.dataset.share),
    );
    for (const i of vazios) i.value = reais(o[i.dataset.share]);
    atualizaFalta();
  }
  /** @type {[string, (el: HTMLElement) => unknown][]} vale o primeiro seletor que o clique acertar */
  const CLIQUES = [
    ['#temaBtn', trocaTema],
    ['#linguaBtn', trocaLingua],
    ['h1>span', voaGorro],
    ['#instalar, #instalarGate', instala],
    ['#fotoTira, #fotoTroca', tiraFoto],
    ['#fotoVer', verFoto],
    ['#fotoGrandeVoltar', closeOverlay],
    ['#splitSeg button', escolheAba],
    ['[data-mais-pessoa]', abreNovaPessoa],
    ['[data-todos]', trocaTodos],
    ['[data-resto]', poeResto],
    ['#restoIgual', divideResto],
    // no caderno em branco a pessoa toca na caixa que fala do ✎, não no ✎: ela abre o anotar também
    ['#settle .empty.anota, #settle [data-anota]', () => $('#fab').click()],
    ['#settle [data-chama]', () => $('#waBtn').click()],
    ['[data-pix]', copiaPix],
    ['[data-undo]', tocaCarimbo],
    ['[data-settle], [data-recebi]', quita],
    ['[data-aviso]', () => tocaAviso()],
    ['#proxRole', proximoRole],
    ['[data-cobra]', cobra],
    [
      '[data-copy-value]',
      (el) => copia(el.dataset.copyValue, diz('Valor copiado. Cola no app do banco.'), diz('Valor')),
    ],
    ['[data-del-expense]', excluiGasto],
    [
      '[data-edit-expense]',
      (el) => {
        const e = achaGasto(el.dataset.editExpense);
        if (e) editaItem(e);
      },
    ],
  ];
  document.addEventListener('click', (ev) => {
    const tgt = /** @type {HTMLElement} */ (ev.target);
    // o item inteiro é um gatilho só: tocar em qualquer parte dele, fora dos botões, abre ou fecha os detalhes
    // (item apagado não abre)
    if (!tgt.closest('a,button,input,label')) {
      const it = /** @type {HTMLElement|null} */ (tgt.closest('.item[data-item]'));
      if (it) abreItem(it);
    }
    for (const [seletor, faz] of CLIQUES) {
      const el = /** @type {HTMLElement|null} */ (tgt.closest(seletor));
      if (el) return void faz(el);
    }
  });
  // os chips de quem divide e o ✔ das linhas das partes marcam a mesma lista
  document.addEventListener('change', (ev) => {
    const tgt = /** @type {HTMLInputElement} */ (ev.target);
    if (tgt.matches('#splitChips input[type=checkbox]')) {
      tgt.closest('.chip').classList.toggle('on', tgt.checked);
      updateHint();
    } else if (tgt.matches('#sharesBox [data-quem]')) {
      const chip = /** @type {HTMLInputElement|null} */ ($(`#splitChips input[value="${tgt.dataset.quem}"]`));
      if (chip) {
        chip.checked = tgt.checked;
        chip.closest('.chip').classList.toggle('on', tgt.checked);
      }
      updateHint();
    }
  });
  // endereço fixo: uma cópia velha em cache não pode mandar gente pro caminho antigo
  const SITE = LOCAL ? location.origin + location.pathname : 'https://tolisa.com.br/';
  // as figurinhas de cobrança, uma pasta cada: nome que se lê no link (as velhas c/h, c/i e c/j seguem de pé pros links já mandados)
  const COBRA_PASTAS = ['semverba', 'sextou', 'fiado'];
  /** a pasta escolhe o preview do link no zap: cada uma tem as suas og: e o vai.js manda pro app.
   * Sem `pasta` é cobrança, e a figurinha sai do código do evento: cada evento fica sempre com a mesma.
   * `quem` vai no &quem=: quem abrir já entra como essa pessoa
   * @param {string} [quem] @param {'pago'|'quitado'} [pasta] */
  const shareUrl = (quem = '', pasta) => {
    // em inglês é uma pasta só, com a og: em inglês, e o vai.js abre o app em inglês
    const dir = EN
      ? 'en'
      : pasta || COBRA_PASTAS[[...roomName].reduce((a, c) => a + c.charCodeAt(0), 0) % COBRA_PASTAS.length];
    return `${SITE}${dir}/?evento=${encodeURIComponent(roomName)}${quem ? '&quem=' + quem : ''}`;
  };
  /** o link do QR, sem a pasta: preview é coisa do zap, e quem escaneia na mesa abre o evento sem o salto
   *  do vai.js. Mais curto, o QR também fica menos denso pra câmera pegar de longe */
  const linkDoQr = () => `${SITE}?evento=${encodeURIComponent(roomName)}${EN ? '&lang=en' : ''}`;
  // api.whatsapp.com, não wa.me: o redirecionamento do wa.me troca emoji acima de
  // U+FFFF (🧾 💸 👉) por U+FFFD na web
  // sem número: o zap abre na escolha de contato, e a pessoa escolhe quem (ou o grupo)
  const abreZap = (txt) =>
    window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(txt), '_blank', 'noopener');
  /** quando a conta de alguém fechou (o último gasto em que a pessoa entrou) e há quantos dias
   *  @param {string} quem @returns {{ at: number, dias: number }} */
  function idadeDaDivida(quem) {
    const at = Math.max(
      0,
      ...state.expenses.filter((e) => e.kind !== 'payment' && e.among.includes(quem)).map((e) => e.at),
    );
    return { at, dias: at ? diasDesde(at) : 0 };
  }
  /** o aniversário da dívida, contado do último gasto em que a pessoa entrou (antes dele a conta dela não tinha
   *  fechado): "🎂 hoje a dívida completa 12 dias", e ela cresce como bebê (mêsversário, aninho, escolinha).
   *  Do mesmo dia não diz nada @param {string} quem */
  function aniversario(quem) {
    const { at, dias } = idadeDaDivida(quem);
    if (dias <= 0) return '';
    const emDias = (n) => (n === 1 ? diz('1 dia') : diz`${n} dias`),
      emMeses = (n) => (n === 1 ? diz('1 mês') : diz`${n} meses`),
      emAnos = (n) => (n === 1 ? diz('1 ano') : diz`${n} anos`);
    if (dias === 7) return '\n' + diz('🎂 hoje a dívida completa 1 semana. já saiu da maternidade 🏥');
    // meses de calendário: de 3/9 a 3/10 é um mês certinho
    const a = new Date(at),
      h = new Date();
    const meses =
      (h.getFullYear() - a.getFullYear()) * 12 + h.getMonth() - a.getMonth() - (h.getDate() < a.getDate() ? 1 : 0);
    if (meses < 1) return '\n' + diz`🎂 hoje a dívida completa ${emDias(dias)}`;
    // o dia 31 num mês de 30 vira o último dia dele
    const fim = new Date(a.getFullYear(), a.getMonth() + meses + 1, 0).getDate(),
      resto = diasDesde(new Date(a.getFullYear(), a.getMonth() + meses, Math.min(a.getDate(), fim)).getTime()),
      anos = Math.floor(meses / 12);
    if (meses === 12 && !resto) return '\n' + diz('🎂🎉 hoje a dívida faz 1 aninho! já anda, já fala, só não se paga');
    if (meses < 12 && !resto)
      return `\n${diz`🎂 hoje é mêsversário da dívida: ${emMeses(meses)}`}${meses === 6 ? diz('. já tá comendo papinha 🥣') : ' 🎈'}`;
    const [grande, miudo] = anos
      ? [emAnos(anos), meses % 12 ? emMeses(meses % 12) : resto ? emDias(resto) : '']
      : [emMeses(meses), emDias(resto)];
    const tempo = miudo ? diz`${grande} e ${miudo}` : grande;
    return `\n${diz`🎂 hoje a dívida completa ${tempo}`}${anos >= 2 ? diz('. já tá na escolinha 🎒') : ''}`;
  }
  // o tom da cobrança acompanha a idade da dívida: na primeira semana é só alegria, depois insiste, e depois de um
  // mês chora (o "tô lisa" fica pra lá). Dentro de cada fase a frase roda a cada cobrança da mesma pessoa, então
  // ninguém recebe a mesma duas vezes seguidas
  /** @type {{ ate: number, frases: ((n: string, v: string, eu: string, ev: string) => string)[] }[]} */
  const COBRANCAS = EN?.COBRANCAS || [
    {
      ate: 7,
      frases: [
        (n, v, eu, ev) => `💅 ${n}, não tô cobrando, só lembrando: faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `🍻 ${n}, o *${ev}* foi bom demais, né? só faltam ${v} pra ${eu}`,
        (n, v, eu, ev) => `🧾 ${n}, o caderninho do *${ev}* diz que faltam ${v} pra ${eu}`,
        (n, v, eu, ev) => `🙂 ${n}, sem pressão (mas com um pouquinho): faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `🧮 ${n}, refiz a conta do *${ev}* e deu igual: faltam ${v} pra ${eu}`,
        (n, v, eu, ev) => `📌 ${n}, só pra não cair no esquecimento: faltam ${v} pra ${eu} no *${ev}*`,
      ],
    },
    {
      ate: 30,
      frases: [
        (n, v, eu, ev) => `🙈 ${n}, odeio ser essa pessoa, mas faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `👀 ${n}, eu de novo: faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `😇 ${n}, eu sei que você não esqueceu, mas faltam ${v} pra ${eu} no *${ev}*`,
      ],
    },
    {
      ate: Infinity,
      frases: [
        (n, v, eu, ev) => `🥲 ${n}, tô lisa, socorro: faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `😭 ${n}, meu extrato tá feio de ver: faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `🕯️ ${n}, acendi uma vela pros ${v} do *${ev}* voltarem pra ${eu}`,
        (n, v, eu, ev) => `🥀 ${n}, tô vendendo o almoço pra pagar a janta: faltam ${v} pra ${eu} no *${ev}*`,
      ],
    },
  ];
  /** as mesmas três fases no natal, de gorro @type {typeof COBRANCAS} */
  const COBRANCAS_NATAL = [
    {
      ate: 7,
      frases: [
        (n, v, eu, ev) => `🎅 ${n}, o Noel pediu pra eu não falar nada, mas faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `🎄 ${n}, então é Natal, e o que você fez? ainda faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `🎁 ${n}, nem precisa de amigo secreto: o presente que ${eu} quer é o pix de ${v} do *${ev}*`,
      ],
    },
    {
      ate: 30,
      frases: [
        (n, v, eu, ev) => `📜 ${n}, conferi a lista duas vezes e você tá nela: faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `🧦 ${n}, ho ho ho, a meia tá pendurada esperando: faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `🍮 ${n}, é pavê ou pacumê? é pix: faltam ${v} pra ${eu} no *${ev}*`,
        (n, v, eu, ev) => `💸 ${n}, antes que o 13º evapore: faltam ${v} pra ${eu} no *${ev}*`,
      ],
    },
    {
      ate: Infinity,
      frases: [
        (n, v, eu, ev) => `💌 ${n}, escrevi cartinha pro Noel pedindo os ${v} do *${ev}* de volta pra ${eu}`,
        (n, v, eu, ev) => `🎄 ${n}, o pisca-pisca apagou e a esperança também: faltam ${v} pra ${eu} no *${ev}*`,
      ],
    },
  ];
  /** a frase da cobrança: a fase sai da idade da dívida, e dentro dela a frase roda a cada vez que a mesma pessoa é
   *  cobrada @param {number} dias @param {number} vez @param {boolean} noNatal */
  function fraseDeCobrar(dias, vez, noNatal) {
    const fases = noNatal ? COBRANCAS_NATAL : COBRANCAS;
    const { frases } = fases.find((f) => dias <= f.ate) || fases[0];
    return frases[vez % frases.length];
  }
  /** cobrar no zap, da linha de quem me deve: o link já entra como a pessoa, e o zap abre
   *  direto do toque (nada de await antes do window.open, senão o celular barra o pop-up) */
  function cobra(el) {
    const [quem, cents] = el.dataset.cobra.split('|');
    cobraNoZap(quem, +cents);
  }
  /** @param {string} quem @param {number} cents */
  function cobraNoZap(quem, cents) {
    if (!state.people.some((p) => p.id === quem)) return;
    const pix = pixKeys[me] ? `\n(pix: ${pixKeys[me]})` : '';
    const vezes = room().charged,
      vez = vezes && typeof vezes === 'object' && Number.isInteger(vezes[quem]) ? vezes[quem] : 0;
    mexe(roomKey(groupId), (o) => {
      o.charged = { ...(o.charged && typeof o.charged === 'object' ? o.charged : {}), [quem]: vez + 1 };
    });
    const lembra = fraseDeCobrar(idadeDaDivida(quem).dias, vez, natal())(
      nameOf(quem),
      comSifrao(cents),
      nameOf(me),
      evento(),
    );
    const msg = `${lembra}${aniversario(quem)}${pix}\n\n${shareUrl(quem)}`;
    abreZap(msg);
  }
  /** o toque no aviso do mêsversário da dívida: o cartão já diz quanto e há quanto tempo, e o cobrar abre o zap
   *  do próprio toque, como o da linha @param {string} quem @param {number} cents */
  function cartaoDeCobrar(quem, cents) {
    const idade = aniversario(quem).replace(/^[\n, ]+/, '');
    overlay(
      `<h2 class="pergunta">${diz`Cobrar ${nomeHtml(quem)}?`}</h2>
      <p class="muted recado">${diz`faltam ${comSifrao(cents)} pra você`}${idade ? `<br>${esc(idade)}` : ''}</p>
      <button id="cobraBtn" class="big">${WA_SVG} ${diz('cobrar no zap')}</button>
      <div class="c voltar"><button id="cancelBtn" class="ghost">${diz('agora não')}</button></div>`,
    );
    $('#cobraBtn').onclick = () => {
      closeOverlay();
      cobraNoZap(quem, cents);
    };
    $('#cancelBtn').onclick = closeOverlay;
  }
  /** o link pode já dizer quem vai abrir: o grupo todo em destaque com o QR do lado, e cada pessoa numa cápsula com contorno e pontinho na cor dela, em duas colunas.
   * Sozinho no evento, fica só o grupo e o QR: é logo na criação que a turma da mesa precisa entrar.
   * Resolve com o id escolhido, '' pra qualquer um, ou null se voltou @returns {Promise<string|null>} */
  function linkPraQuem() {
    const outros = state.people.filter((p) => p.id !== me);
    return new Promise((res) => {
      overlay(
        `<h2 class="pergunta">${diz('Mandar pra quem?')}</h2>
      <div class="grupo"><button class="big" data-link-pra="">${ELO_ICONE}${diz('pro grupo todo')}</button><button id="qrBtn" class="qrbtn" aria-label="${diz('mostrar QR')}" title="${diz('mostrar QR')}">${QR_ICONE}</button></div>
      ${
        outros.length
          ? `<div class="c muted linkou">${diz('ou só pra:')}</div>
      ${linkpras(outros, 'link-pra')}`
          : ''
      }
      <div class="c voltar"><button id="cancelBtn" class="ghost">${diz('voltar')}</button></div>`,
      );
      overlayCancel = () => res(null);
      $('#qrBtn').onclick = () => {
        overlayCancel = null;
        res(null);
        mostraQr();
      };
      for (const b of inputs('#overlayBox [data-link-pra]'))
        b.onclick = () => {
          overlayCancel = null;
          closeOverlay();
          res(b.dataset.linkPra || '');
        };
      $('#cancelBtn').onclick = () => {
        overlayCancel = null;
        closeOverlay();
        res(null);
      };
    });
  }
  // o link do grupo: um elo de corrente em pixel, do mesmo jeito do QR
  const ELO_ICONE =
    '<svg viewBox="0 0 9 9" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M0 3h1v3H0zM1 2h3v1H1zM1 6h3v1H1zM4 3h1v1H4zM3 4h3v1H3zM4 5h1v1H4zM5 2h3v1H5zM5 6h3v1H5zM8 3h1v3H8z"/></svg>';
  // na mesa a turma tá do lado: o QR grande do link do grupo, e quem escanear cai no evento
  const QR_ICONE =
    '<svg viewBox="0 0 7 7" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M0 0h3v3H0zM1 1v1h1V1zM4 0h3v3H4zM5 1v1h1V1zM0 4h3v3H0zM1 5v1h1V5zM4 4h1v1H4zM6 4h1v1H6zM5 5h1v1H5zM4 6h1v1H4zM6 6h1v1H6z" fill-rule="evenodd"/></svg>';
  function mostraQr() {
    const url = linkDoQr(),
      svg = qrSvg(url);
    if (!svg) return showCopy(diz('Link do evento'), url); // link comprido demais pro QR
    overlay(
      `<h2 class="pergunta">${diz('Aponta a câmera')}</h2>
      <div class="qr">${svg}</div>
      <p class="muted recado c">${diz`quem escanear cai no ${esc(evento())}`}</p>
      <p class="c linkQr"><a id="qrLink" class="link" role="button" tabindex="0" title="${diz('copiar o link')}">${esc(url.replace(/^https?:\/\//, ''))}</a></p>
      <p class="c"><a id="mesaLink" class="link" target="_blank" href="${esc(`${SITE}mesa/?evento=${encodeURIComponent(roomName)}&nome=${encodeURIComponent(evento())}${EN ? '&lang=en' : ''}`)}">${diz('imprimir plaquinha de mesa')}</a></p>
      <div class="c voltar"><button id="cancelBtn" class="ghost">${diz('fechar')}</button></div>`,
    );
    $('#cancelBtn').onclick = closeOverlay;
    // o link embaixo do QR se copia num toque: é dele que sai o convite sem passar pelo zap
    $('#qrLink').onclick = () => copia(url, diz('Link copiado'), diz('Link do evento'));
    $('#cancelBtn').focus(); // o botão que tinha o foco sumiu com o cartão anterior
    acendeTela();
  }
  function summaryText(quem = '') {
    const st = settlements(balances());
    const ev = evento() || diz('acerto');
    if (!st.length) return `${diz`🎉 tá tudo quitado no *${ev}*!`}\n${shareUrl(quem, 'quitado')}`;
    // evento parado muda o tom: lembra, e depois de um mês a diva cobra
    const dias = state.updatedAt ? diasDesde(state.updatedAt) : 0,
      pendurado = comSifrao(st.reduce((a, t) => a + t.cents, 0));
    const abre =
      dias >= ESQUECIDO_DIAS
        ? diz`💅 meu bem, o *${ev}* faz ${dias} dias e tem ${pendurado} pendurado. fiado tem limite, viu?`
        : dias >= PARADO_DIAS
          ? diz`👀 lembra do *${ev}*? faz ${dias} dias e ainda tem ${pendurado} pendurado…`
          : diz`🧾 acerto do *${ev}*`;
    // um bloco por quem recebe, com o pix uma vez só no título: muita gente devendo pra uma pessoa virava uma
    // parede de texto com o mesmo pix em cada linha
    const quemRecebe = [...new Set(st.map((t) => t.to))];
    return [
      abre,
      '',
      ...quemRecebe.flatMap((to) => [
        `${diz`👉 pra *${nameOf(to)}*`}${pixKeys[to] ? ` · pix ${pixKeys[to]}` : ''}`,
        ...gruposDoValor(st.filter((t) => t.to === to)),
        '',
      ]),
      diz`tudo aqui 👉 ${shareUrl(quem)}`,
    ].join('\n');
  }
  /** "Ana, Bia e Caio" @param {string[]} nomes */
  const juntaNomes = (nomes) =>
    nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')}${diz(' e ')}${nomes.at(-1)}` : nomes[0];
  /** quem deve o mesmo valor pra mesma pessoa vira uma linha só ("Ana e Bia: R$ 45,00 cada"). O rateio deixa um
   *  centavo a mais em alguém, e duas pessoas pagando diferente o que se dividiu igual fica esquisito: quem fica a
   *  um centavo entra no grupo, e a linha leva o valor de cima
   *  @param {Transfer[]} dividas de uma pessoa só @returns {string[]} */
  function gruposDoValor(dividas) {
    /** @type {Transfer[][]} */
    const grupos = [];
    for (const t of dividas) {
      const g = grupos.find((g) => g.every((x) => Math.abs(x.cents - t.cents) <= 1));
      if (g) g.push(t);
      else grupos.push([t]);
    }
    return grupos.map((g) => {
      const valor = comSifrao(Math.max(...g.map((t) => t.cents)));
      return `• ${juntaNomes(g.map((t) => nameOf(t.from)))}: ${g.length > 1 ? diz`${valor} cada` : valor}`;
    });
  }
  // #endregion
  // #region imagem da comanda
  // ---------- imagem da comanda (canvas) ----------
  // a comanda é uma nota de papel impressa em fonte de máquina: cada letra tem a mesma
  // largura, então tudo se conta em colunas, como numa impressora de cupom
  // a comanda mostra só os itens mais novos: viagem de uma semana passava de 12 mil px e o
  // Safari do iPhone não gera imagem acima de ~16 Mpx. O total soma tudo, o resto fica no link
  const TETO_ITENS = 25;
  /** os itens da comanda, do mais novo pro mais velho, até o teto; quantos ficaram de fora e o total de todos
   *  @param {Expense[]} expenses */
  function itensDaComanda(expenses) {
    const todos = expenses.filter((e) => e.kind !== 'payment').reverse();
    return {
      items: todos.slice(0, TETO_ITENS),
      fora: todos.length - Math.min(todos.length, TETO_ITENS),
      totalCents: todos.reduce((a, e) => a + centavos(e), 0),
    };
  }
  async function renderReceipt() {
    await document.fonts.load("28px 'VT323'");
    const saldo = balances(),
      acerto = settlements(saldo);
    const { items, fora, totalCents } = itensDaComanda(state.expenses);
    const LARGURA = 720, // da imagem
      MARGEM = 24, // a borda escura em volta do papel
      RECUO = 36, // da beira do papel até o texto
      ESCALA = 2, // pixels de verdade por pixel desenhado (fica nítido no celular)
      FONTE = 28,
      ENTRELINHA = 34;
    const ESQ = MARGEM + RECUO; // onde o texto começa
    const TINTA = '#2a2a2a',
      TINTA_CLARA = '#5a5a5a',
      PAPEL = '#efe9d8',
      VERDE = '#15703a';
    const agora = new Date();
    /** escreve a comanda inteira e diz em que altura ela acabou
     *  @param {CanvasRenderingContext2D} ctx */
    const desenha = (ctx) => {
      ctx.font = `${FONTE}px 'VT323'`;
      ctx.textBaseline = 'alphabetic';
      const larguraLetra = ctx.measureText('M').width,
        COLUNAS = Math.floor((LARGURA - 2 * MARGEM - 2 * RECUO) / larguraLetra);
      let y = MARGEM + 12 + 50; // a linha em que o próximo texto entra

      /** pinta o marca-texto atrás de `len` letras a partir da coluna `col` da linha atual */
      const marcaTexto = (col, len, cor) => {
        ctx.fillStyle = cor;
        ctx.fillRect(ESQ + col * larguraLetra - 3, y - FONTE * 0.72, len * larguraLetra + 6, FONTE * 0.9);
      };
      const maiusc = (t) => String(t).toUpperCase();
      // a coluna continua contada em unidade UTF-16, que é o que a régua do papel usa;
      // o apara() só não deixa a conta parar no meio de um par surrogate
      /** o texto em maiúsculas, cortado com … se passar de n colunas */
      const cabe = (t, n) => {
        t = maiusc(t);
        return t.length > n ? apara(t.slice(0, Math.max(1, n - 1))) + '…' : t;
      };
      const escreve = (t, cor = TINTA) => {
        ctx.fillStyle = cor;
        ctx.textAlign = 'left';
        ctx.fillText(t, ESQ, y);
        y += ENTRELINHA;
      };
      const centraliza = (t) => {
        ctx.textAlign = 'center';
        ctx.fillStyle = TINTA;
        ctx.fillText(t, LARGURA / 2, y);
        y += ENTRELINHA;
      };
      /** o título no meio da linha de corte, como os da tela: "------ FALTA PAGAR ------" */
      const corte = (t) => {
        const lado = Math.max(3, Math.floor((COLUNAS - t.length - 2) / 2)),
          tr = '-'.repeat(lado),
          x = ESQ + ((COLUNAS - 2 * lado - t.length - 2) / 2) * larguraLetra;
        ctx.textAlign = 'left';
        ctx.fillStyle = TINTA_CLARA;
        ctx.fillText(tr, x, y);
        ctx.fillText(tr, x + (lado + t.length + 2) * larguraLetra, y);
        ctx.fillStyle = TINTA;
        ctx.fillText(t, x + (lado + 1) * larguraLetra, y);
        y += ENTRELINHA;
      };
      const pula = () => {
        y += ENTRELINHA * 0.6;
      };
      /** "ALGO ........ VALOR", ocupando a linha toda */
      const comPontinhos = (l, v) => {
        l = cabe(l, COLUNAS - 10 - 2); // guarda 10 colunas pro valor
        const pontos = '.'.repeat(Math.max(1, COLUNAS - l.length - v.length - 2));
        return `${l} ${pontos} ${v}`;
      };
      // as iniciais de quem divide ("F J L"): letras suficientes pra ninguém se confundir
      const semAcento = (t) => maiusc(t).normalize('NFD').replace(/[̀-ͯ]/g, '');
      const primeiras = (t, k) => apara(t.slice(0, k));
      const inicial = (id) => {
        const n = semAcento(nameOf(id));
        let k = 1;
        while (
          k < n.length &&
          state.people.some((p) => p.id !== id && primeiras(semAcento(nameOf(p.id)), k) === primeiras(n, k))
        )
          k++;
        return primeiras(n, k);
      };
      /** escreve pedaços de texto, com marca-texto nos que têm `id`, quebrando a linha
       *  quando o próximo pedaço (ou `w` colunas) não cabe
       *  @param {{ t: string, id?: string, w?: number }[]} pedacos */
      const escreveQuebrando = (pedacos) => {
        let col = 0,
          t = '';
        for (const p of pedacos) {
          if (!p.t) continue;
          if (col > 2 && col + (p.w || p.t.length) > COLUNAS) {
            escreve(t.trimEnd(), TINTA_CLARA);
            t = '  ';
            col = 2;
          }
          if (p.id) marcaTexto(col, p.t.length, markForte(p.id));
          t += p.t;
          col += p.t.length;
        }
        if (t.trim()) escreve(t.trimEnd(), TINTA_CLARA);
      };

      // cabeçalho
      const data = agora.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: '2-digit' });
      const hora = agora.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }) + (EN ? '' : 'H');
      // o nome do app grande no topo, como o letreiro da nota; o resto segue na letra da máquina
      ctx.font = `64px 'VT323'`;
      ctx.textAlign = 'center';
      ctx.fillStyle = TINTA;
      ctx.fillText(diz('TÔ LISA'), LARGURA / 2, y + 18);
      y += 70;
      ctx.font = `${FONTE}px 'VT323'`;
      centraliza(cabe(`${maiusc(evento())} · ${data} ${hora}`, COLUNAS));
      pula();

      // saldo: quem ainda paga quem, e depois quem já está quite
      corte(diz('FALTA PAGAR'));
      pula();
      if (!acerto.length) centraliza(diz('TUDO QUITADO'));
      const paga = ` ${diz('PAGA')} `,
        cifra = CURRENCY && CURRENCY + ' ';
      for (const t of acerto) {
        const de = cabe(nameOf(t.from), 12),
          pra = cabe(nameOf(t.to), 12);
        marcaTexto(0, de.length, markForte(t.from));
        marcaTexto(de.length + paga.length, pra.length, markForte(t.to));
        escreve(comPontinhos(de + paga + pra, cifra + reais(t.cents)));
      }
      const quites = state.people.filter((p) => (saldo.get(p.id) || 0) === 0);
      if (quites.length && acerto.length) pula();
      for (const p of quites) {
        const n = cabe(nameOf(p.id), COLUNAS - 16);
        marcaTexto(0, n.length, markForte(p.id));
        escreve(comPontinhos(n, diz('QUITE')), VERDE);
      }

      // itens: descrição ...... valor, com quem pagou e como dividiu embaixo
      pula();
      corte(diz('ITENS'));
      pula();
      if (!items.length) escreve(diz('NADA ANOTADO'));
      for (const e of items) {
        escreve(comPontinhos(e.desc, reais(centavos(e))));
        const pagou = cabe(nameOf(e.payer), 14);
        marcaTexto(2, pagou.length, markForte(e.payer));
        /** @type {{ t: string, id?: string, w?: number }[]} */
        const pedacos = [{ t: '  ' }, { t: pagou, id: e.payer }, { t: ` ${diz('PAGOU')} · ` }];
        const virgula = (i) => (i < e.among.length - 1 ? ', ' : '');
        if (!ehIgual(e)) {
          // partes diferentes: cada nome com o valor dele
          e.among.forEach((id, i) => {
            const n = cabe(nameOf(id), 14),
              v = ' ' + reais(e.shares[id] || 0);
            pedacos.push({ t: n, id, w: n.length + v.length }, { t: v + virgula(i) });
          });
          escreveQuebrando(pedacos);
          continue;
        }
        if (!e.among.includes(e.payer)) {
          // empréstimo: quem pagou não entra na divisão
          e.among.forEach((id, i) => pedacos.push({ t: cabe(nameOf(id), 14), id }, { t: virgula(i) }));
          pedacos.push({ t: ` ${e.among.length === 1 ? diz('DEVE TUDO') : diz('DEVEM TUDO')}` });
          escreveQuebrando(pedacos);
          continue;
        }
        if (state.people.every((p) => e.among.includes(p.id))) {
          escreve('  ' + cabe(diz`${pagou} pagou · ÷${e.among.length} todos`, COLUNAS - 2), TINTA_CLARA);
          continue;
        }
        // igual entre alguns: as iniciais de quem divide, até onde couber
        const inicio = `  ${pagou} ${diz('PAGOU')} · ÷${e.among.length} `;
        let col = inicio.length,
          t = inicio;
        for (const id of e.among) {
          const ini = inicial(id);
          if (col + ini.length > COLUNAS) break;
          marcaTexto(col, ini.length, markForte(id));
          t += ini + ' ';
          col += ini.length + 1;
        }
        escreve(t.trimEnd(), TINTA_CLARA);
      }
      if (fora) {
        pula();
        centraliza(diz`+ ${fora} ITENS · TUDO NO LINK`);
      }
      pula();
      escreve(comPontinhos('TOTAL', cifra + reais(totalCents)), TINTA_CLARA);
      pula();

      // no fim, o QR do link do grupo na esquerda, como o da nota fiscal (a imagem encaminhada sem o texto
      // ainda leva pro evento), e do lado o nome do evento, o convite pra apontar a câmera e o site
      const qr = qrMatriz(linkDoQr());
      const MODULO = 4,
        lado = qr ? qr.length * MODULO : 0,
        topo = Math.round(y); // pixel inteiro: módulo em meio pixel deixa fresta clara entre um e outro
      if (qr) {
        ctx.fillStyle = TINTA;
        qr.forEach((l, i) =>
          l.forEach((preto, j) => preto && ctx.fillRect(ESQ + j * MODULO, topo + i * MODULO, MODULO, MODULO)),
        );
      }
      const tx = qr ? ESQ + lado + 28 : ESQ,
        altura = Math.max(lado, 3 * ENTRELINHA),
        meio = topo + altura / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = TINTA;
      ctx.fillText(cabe(evento(), Math.floor((LARGURA - ESQ - tx) / larguraLetra)), tx, meio - 22);
      ctx.fillStyle = TINTA_CLARA;
      if (qr) ctx.fillText(diz('aponta a câmera pra entrar'), tx, meio + 10);
      ctx.fillText(EN ? 'tolisa.com.br/en' : 'tolisa.com.br', tx, qr ? meio + 42 : meio + 10);
      y = topo + altura + ENTRELINHA; // a folga até o picote
      return y;
    };

    // o papel na altura exata: o texto quebra conforme os nomes, então a altura só se sabe
    // escrevendo. Primeiro escreve num rascunho de 1 px só pra medir, depois no papel de verdade:
    // fundo escuro, papel com a borda picotada em zigue-zague em cima e embaixo, riscos bem
    // leves de papel térmico, e o texto por cima
    const ALTURA =
      desenha(/** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'))) +
      MARGEM +
      12;
    const papel = document.createElement('canvas');
    papel.width = LARGURA * ESCALA;
    papel.height = ALTURA * ESCALA;
    const p = papel.getContext('2d');
    p.scale(ESCALA, ESCALA);
    p.fillStyle = '#262626';
    p.fillRect(0, 0, LARGURA, ALTURA);
    p.fillStyle = PAPEL;
    p.fillRect(MARGEM, MARGEM + 12, LARGURA - 2 * MARGEM, ALTURA - 2 * MARGEM - 24);
    for (let i = 0; i < (LARGURA - 2 * MARGEM) / 12; i++) {
      const x = MARGEM + i * 12;
      p.beginPath();
      p.moveTo(x, MARGEM + 12);
      p.lineTo(x + 6, MARGEM);
      p.lineTo(x + 12, MARGEM + 12);
      p.fill();
      p.beginPath();
      p.moveTo(x, ALTURA - MARGEM - 12);
      p.lineTo(x + 6, ALTURA - MARGEM);
      p.lineTo(x + 12, ALTURA - MARGEM - 12);
      p.fill();
    }
    p.fillStyle = 'rgba(0,0,0,.03)';
    for (let yy = MARGEM; yy < ALTURA - MARGEM; yy += 4) p.fillRect(MARGEM, yy, LARGURA - 2 * MARGEM, 1);
    desenha(p);
    return new Promise((res) => papel.toBlob(res, 'image/png'));
  }
  // compartilhar começa perguntando pra quem é o link: quem abrir já entra como essa pessoa
  $('#waBtn').onclick = async () => {
    const btn = $('#waBtn');
    const quem = await linkPraQuem();
    if (quem === null) return;
    // sem gasto não tem comanda: vai o convite, pela folha de compartilhar do celular ou pelo zap.
    // Copiar o link fica de reserva, pra folha que não abre
    if (!state.expenses.length) {
      const link = shareUrl(quem);
      const convite = diz`🍻 bora rachar o *${evento() || diz('rolê')}*? cada um anota o que pagou e a conta sai sozinha 👉 ${link}`;
      if (!navigator.share) return abreZap(convite);
      try {
        await navigator.share({ text: convite });
      } catch (e) {
        if (e.name !== 'AbortError')
          copia(link, diz('Link copiado. Agora é só colar no grupo.'), diz('Link do evento'));
      }
      return;
    }
    const waText = () => abreZap(summaryText(quem));
    btn.disabled = true;
    toast(diz('Fazendo a nota…'));
    try {
      const blob = await renderReceipt();
      const file = new File([blob], `evento-${evento() || 'grupo'}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: summaryText(quem) });
          return;
        } catch (e) {
          if (e.name === 'AbortError') return;
        }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast(diz('Nota salva. Abrindo o zap…'));
      waText();
    } catch (e) {
      toast(diz('A imagem não saiu. Vai só o texto.'));
      waText();
    } finally {
      btn.disabled = false;
    }
  };
  if ('serviceWorker' in navigator && location.protocol === 'https:')
    navigator.serviceWorker.register('sw.js').catch(() => {});

  // #endregion
  // #region instalar
  // ---------- instalar na tela de início ----------
  // O navegador avisa que dá (beforeinstallprompt) e espera o site pedir. O #instalar,
  // no topo da nota, embaixo do subtítulo, pede, e o #instalarGate também: o mesmo botão, embaixo do criar evento
  // da tela de início, pra quem acabou de chegar já instalar. O toque do ✎ também convida, uma vez só, na segunda visita e só
  // com gasto anotado. No iPhone o evento não existe: o botão ensina o caminho do Safari.
  let convite = null;
  const jaInstalado = () =>
    matchMedia('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone === true; // standalone é só do Safari
  const ehIOS = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPad se passa por Mac
  const mostraInstalar = () => {
    const nao = jaInstalado() || !(convite || ehIOS());
    for (const b of document.querySelectorAll('#instalar, #instalarGate')) b.classList.toggle('hidden', nao);
  };
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    convite = ev;
    mostraInstalar();
  });
  window.addEventListener('appinstalled', () => {
    convite = null;
    setDevice('installPrompted', true);
    mostraInstalar();
    toast(diz('Instalado! 🎉'));
  });
  /** o convite do navegador: o evento só serve pra um prompt(), depois some e o navegador manda
   *  outro quando quiser. Aceite ou recuse, o ✎ e o 🔔 não perguntam de novo */
  async function pedeInstalar() {
    const c = convite;
    convite = null;
    setDevice('installPrompted', true);
    mostraInstalar();
    c.prompt();
    return (await c.userChoice).outcome === 'accepted';
  }
  async function instala() {
    if (convite) {
      if (!(await pedeInstalar())) toast(diz('Deixa pra próxima, meu bem.'));
      return;
    }
    ensinaInstalar();
  }
  /** o navegador de dentro do Facebook e do Instagram não instala. O Chrome e o Edge do iPhone instalam
   *  pelo Compartilhar deles desde o iOS 16.4, então seguem com o passo a passo */
  const foraDoSafari = () => /FBAN|FBAV|Instagram/.test(navigator.userAgent);
  /** o passo a passo do Safari, com o porquê em cima quando quem pediu foi o 🔔 (HTML: já vem escapado) */
  function ensinaInstalar(porque = '') {
    if (foraDoSafari()) {
      // o Safari não enxerga o que este navegador guardou: o link do evento já entra como a pessoa
      const link = groupId ? shareUrl(me || '') : SITE;
      overlay(`<h2>${diz('Instalar')}</h2>${porque ? `<p class="porque">${porque}</p>` : ''}
        <p class="porque">${diz('Daqui não dá pra instalar: só pelo <b>Safari</b>. Copia o link, abre o Safari e cola lá em cima.')}</p>
        <button id="instLink" class="big">${diz('copiar o link')}</button>
        <div class="c voltar"><button id="instOk" class="ghost">${diz('fechar')}</button></div>`);
      $('#instLink').onclick = () => copia(link, diz('Link copiado. Agora cola no Safari.'), diz('Link pro Safari'));
      $('#instOk').onclick = closeOverlay;
      return;
    }
    // quadrinhos: cada passo com o desenho do que vai aparecer no Safari e o botão a tocar
    // pintado, e uma seta pulando em cima do lugar de verdade. O Safari 26 guarda o
    // Compartilhar no •••, no canto de baixo; o antigo deixa ele no meio da barra de baixo,
    // e o iPad, em cima
    const ver = +((navigator.userAgent.match(/Version\/(\d+)/) || [])[1] || 26);
    const ipad = /ipad/i.test(navigator.userAgent) || navigator.platform === 'MacIntel';
    const onde = ipad ? 'cima' : ver >= 26 ? 'canto' : 'meio';
    const passo = (n, tela, txt) =>
      `<div class="passo"><div class="tela">${tela}</div><p><b>${n}.</b> ${txt}</p></div>`;
    const compartilhar = (n) =>
      passo(
        n,
        `<span>${diz('Copiar')}</span><span class="toca">${SHARE_SVG} ${diz('Compartilhar')}</span>`,
        diz('toque em <b>Compartilhar</b>.'),
      );
    const tela = (n) =>
      passo(
        n,
        `<span>${diz('Adicionar aos Favoritos')}</span><span class="toca">${MAIS_SVG} ${diz('Tela de Início')}</span>`,
        diz('desça e toque em <b>Adicionar à Tela de Início</b>.'),
      );
    const passos =
      onde === 'canto'
        ? passo(
            1,
            `<div class="barra"><span>tolisa.com.br</span><span class="toca">•••</span></div>`,
            diz('toque no <b>•••</b> lá embaixo.'),
          ) +
          compartilhar(2) +
          tela(3)
        : passo(
            1,
            `<div class="barra"><span class="toca">${SHARE_SVG}</span></div>`,
            onde === 'cima'
              ? diz`toque no <b>${SHARE_SVG}</b> lá em cima.`
              : diz`toque no <b>${SHARE_SVG}</b> lá embaixo.`,
          ) + tela(2);
    overlay(`<h2>${diz('Instalar')}</h2>${porque ? `<p class="porque">${porque}</p>` : ''}${passos}
      <button id="instOk" class="sec" style="margin-top:10px">${diz('entendi')}</button>
      <svg class="seta ${onde}" width="150" height="190" viewBox="0 0 150 190" aria-hidden="true"><path d="M20 8C30 90 70 150 122 176"/><path d="M96 178H124L116 152"/></svg>`);
    $('#overlay').classList.add('ensina', onde);
    $('#instOk').onclick = closeOverlay;
  }
  mostraInstalar();
  function convidaInstalar() {
    if (!convite || device().installPrompted || jaInstalado()) return;
    if (visitas < 2 || !state || !state.expenses.length) return;
    pedeInstalar().catch(() => {});
  }
  function festa(x, y) {
    if (semMovimento()) return;
    const box = document.createElement('div');
    box.className = 'confete';
    box.style.left = x + 'px';
    box.style.top = y + 'px';
    for (let i = 0; i < 26; i++) {
      const s = document.createElement('i');
      const ang = Math.random() * Math.PI * 2,
        d = 50 + Math.random() * 130;
      s.style.cssText = `--dx:${(Math.cos(ang) * d).toFixed(0)}px;--dy:${(Math.sin(ang) * d - 60).toFixed(0)}px;--rot:${(Math.random() * 900 - 450).toFixed(0)}deg;--del:${(Math.random() * 90).toFixed(0)}ms;background:${corDe(i)}`;
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 1400);
  }
  // #endregion
  // #region a ficha do rodapé
  // ---------- a ficha do rodapé (a diva) ----------
  // a diva só é jogada quando o código de barras entra na tela. O lugar sai de
  // uma lista de cantos ao redor do código, sempre acima do "sincronizado", e o
  // voo às vezes vem direto, às vezes dando cambalhota
  (function jogaDiva() {
    const el = /** @type {HTMLElement|null} */ (document.querySelector('.stain'));
    const bars = /** @type {HTMLElement|null} */ (document.querySelector('.bars'));
    if (!el || !bars) return;
    const r = (a, b) => a + Math.random() * (b - a);
    const D = 70,
      folga = 6; // tamanho da figurinha
    let slot = 0;
    /** as vagas vazias do rodapé, medidas na página de agora */
    const vagas = () => {
      const papelOu = bars.offsetParent;
      if (!papelOu) return null; // escondido (tela de código, carregando)
      const bt = bars.offsetTop,
        bl = bars.offsetLeft,
        bw = bars.offsetWidth,
        bh = bars.offsetHeight;
      const papel = /** @type {HTMLElement} */ (papelOu);
      const larg = papel.clientWidth,
        alt = papel.clientHeight;
      const st = $('#status'),
        sy = st ? st.offsetTop - D * 0.35 : bt + bh;
      const frase = $('#signoff'),
        caixa = frase && frase.parentElement;
      // teto: a linha tracejada logo acima do "* * *". Dali pra cima é conta, não é rodapé.
      const topo = caixa ? caixa.offsetTop - D * 0.4 : bt - D * 0.25;
      const base = bt + bh - D + folga;
      // a ficha cai inteira dentro do papel: a folga cobre o empurrãozinho do --dx/--dy
      const yMax = Math.max(topo, alt - D - 12);
      const dentro = (p) => ({ x: Math.max(12, Math.min(p.x, larg - D - 12)), y: Math.min(Math.max(p.y, topo), yMax) });
      const v = [
        { x: bl + bw - D * 0.9, y: base }, // ponta direita do código
        { x: bl, y: base }, // ponta esquerda do código
        { x: bl + bw / 2 - D / 2, y: base }, // em cima do código, no meio
        { x: bl + bw - D, y: bt - D * 0.25 }, // topo do código, à direita
        { x: bl, y: bt - D * 0.25 }, // topo do código, à esquerda
        { x: 12, y: sy }, // ao lado do sincronizado, à esquerda
        { x: larg - D - 12, y: sy }, // ao lado do sincronizado, à direita
      ];
      // ao lado do "valeu, meu bem!" só entra se sobrar vão dos dois lados: recado não se tapa
      if (caixa && frase) {
        const vao = (larg - frase.offsetWidth) / 2;
        if (vao >= D + 14) {
          const fy = caixa.offsetTop + caixa.offsetHeight / 2 - D / 2;
          v.push({ x: 12, y: fy }, { x: larg - D - 12, y: fy });
        }
      }
      return v.map(dentro);
    };
    const vaga = (i) => {
      const v = vagas();
      return v && v[i];
    };
    // a página muda de altura ao longo da vida (entrar no evento, abrir itens),
    // então a vaga é recalculada, não guardada em pixels
    const posiciona = () => {
      const p = vaga(slot);
      if (!p || el.classList.contains('solta') || el.classList.contains('largada')) return;
      el.style.left = Math.round(p.x) + 'px';
      el.style.top = Math.round(p.y) + 'px';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    };
    const sorteiaVaga = () => {
      const v = vagas();
      slot = Math.floor(Math.random() * (v ? v.length : 5));
      posiciona();
      el.style.setProperty('--dx', r(-8, 8).toFixed(1) + 'px');
      el.style.setProperty('--dy', r(-6, 6).toFixed(1) + 'px');
      el.style.setProperty('--rot', r(-28, 12).toFixed(1) + 'deg');
      // a ficha é jogada de fora do papel: entra pela esquerda, pela direita ou de baixo
      const vindo = Math.floor(Math.random() * 3);
      const vx = vindo === 0 ? -r(170, 280) : vindo === 1 ? r(170, 280) : r(-70, 70);
      // ela pode nascer fora do papel, mas não abaixo do fim da página: o documento
      // cresceria no meio do voo e a barra de rolagem encolhia na mão de quem lê.
      // A folga é o rodapé do body, que é onde ainda cabe ficha sem esticar nada
      const papel = /** @type {HTMLElement|null} */ (bars.offsetParent);
      const folgaBaixo = papel
        ? Math.max(
            0,
            document.documentElement.scrollHeight - (papel.offsetTop + (parseFloat(el.style.top) || 0) + D) - 8,
          )
        : 0;
      const vy = Math.min(vindo === 2 ? r(140, 230) : r(-30, 60), folgaBaixo);
      el.style.setProperty('--vx', vx.toFixed(0) + 'px');
      el.style.setProperty('--vy', vy.toFixed(0) + 'px');
      // quase sempre um voo só; de vez em quando cambalhota, e raramente ela teima e quica de novo
      const jeito = Math.random();
      el.classList.toggle('cambalhota', jeito < 0.4);
      el.classList.toggle('requica', jeito >= 0.4 && jeito < 0.52);
    };
    sorteiaVaga();
    if ('ResizeObserver' in window) new ResizeObserver(posiciona).observe($('#app'));
    window.addEventListener('resize', posiciona);
    // a ficha espera a pessoa chegar no fim da página (numa tela alta o código de barras
    // já aparece na abertura, e ela cairia sem ninguém ver). Na fila ela vem logo depois
    // dos riscos, antes do Sou Fulano e do ✎, que esperam ela.
    const DIVA_MS = 1100,
      FOLGA = 8;
    const noFim = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - FOLGA;
    let jogada = false,
      marcada = false,
      aviso = 0;
    ficha.vem = () => {
      if (!jogada) confere();
      return jogada && !marcada;
    };
    const confere = () => {
      // ainda carregando, a nota é só o spinner: numa tela alta isso já é o "fim da
      // página" e a ficha caía antes do evento existir
      if (jogada || $('#app').classList.contains('loading')) return;
      if (el.classList.contains('hidden') || !noFim()) return; // nota sem gasto: a ficha espera
      // com cartão ou o anotar abertos ela cairia por trás, sem ninguém ver: espera fechar
      if (!semCartao() || !$('#sheet').classList.contains('hidden')) return;
      jogada = true;
      sorteiaVaga();
      clearTimeout(aviso);
      // sem movimento não há voo nem fila pra esperar: aparece já pousada, pegável no mesmo toque
      if (semMovimento()) {
        marcada = true;
        el.classList.add('pousou');
        render();
        return;
      }
      // as seções só entram na fila depois que o #app sai do loading e o observador
      // reporta; pegar a vez no mesmo quadro fazia a ficha furar tudo. Um respiro e
      // aí sim ela pega o último lugar.
      aviso = setTimeout(() => {
        const t = agenda(DIVA_MS);
        marcada = true;
        render(); // agora o Sou Fulano e o ✎ entram, atrás dela
        aviso = setTimeout(
          () => {
            el.classList.add('voou');
            // o movimento reduzido ligado no meio da espera não tem animationend: já pousa
            if (semMovimento()) {
              el.classList.remove('voou');
              el.classList.add('pousou');
            }
          },
          Math.max(0, t - Date.now()),
        );
      }, 400);
    };
    window.addEventListener('scroll', confere, { passive: true });
    window.addEventListener('resize', confere);
    if ('ResizeObserver' in window) new ResizeObserver(confere).observe($('#app'));
    for (const q of ['#overlay', '#sheet'])
      new MutationObserver(confere).observe($(q), { attributes: true, attributeFilter: ['class'] });
    // uma jogada só: chegar no fim de novo não traz outra, até o ficha.rejoga() (trocou de
    // nome, a ficha entrou num botão, a diva voltou a falar).
    // pousou: a ficha passa a ser pegável, já no primeiro toque. Agarrada, sai do papel pro
    // body (fixed dentro de algo com transform não fica fixo) e vai presa no dedo; largada
    // devagar, assenta no papel onde parou; solta num botão, aperta ele; jogada com força,
    // voa pra fora da tela e some.
    const casa = el.parentElement,
      depois = el.nextSibling;
    // pega com o dedo e com o mouse
    // presa no dedo pelo ponto em que foi pega, rola que nem moeda na mesa: cada px pro lado gira o que a
    // borda andou (uma volta a cada perímetro da ficha, 70px de diâmetro). Largada devagar, fica onde
    // parou; jogada com força, sai voando e some
    const ROLA = 360 / (Math.PI * 70), // graus por px
      ARREMESSO = 0.7; // px por ms: mais rápido que isso na largada, ela voa
    const rotAgora = () => {
      const g = parseFloat(el.style.getPropertyValue('--rot'));
      return Number.isFinite(g) ? g : -16;
    };
    let pega = null,
      voo = 0;
    // soltar a ficha em cima de um botão aperta ele, que nem ficha em fenda de máquina: no
    // ▸ dos itens abre a lista, no ✔ quita (que já pergunta antes), no copiar pix copia.
    // Vale o centro da ficha, não a ponta do dedo, e só depois de arrastar de verdade:
    // agarrar e soltar no lugar, ou um arremesso que passa voando por cima, não aperta nada
    const ALVOS =
      '#itemsHead, [data-settle], [data-pix], [data-copy-value], #fab, #waBtn, #whoBtn, #roomLabel, #toggleAll';
    const ARRASTO = 24; // px do dedo até a ficha passar a mirar
    /** @returns {HTMLElement|null} o botão debaixo do centro da ficha */
    const mirado = () => {
      const b = el.getBoundingClientRect(),
        x = b.left + b.width / 2,
        y = b.top + b.height / 2;
      const n = document.elementsFromPoint(x, y).find((n) => n !== el);
      const a = /** @type {HTMLElement|null} */ (n && n.closest(ALVOS));
      if (!a || a.classList.contains('hidden') || /** @type {HTMLButtonElement} */ (a).disabled) return null;
      // o centro tem que cair no botão mesmo: a folga que o ✔ ganha pro dedo não vale pra ficha
      const r = a.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? a : null;
    };
    // o botão mirado acende, e a ficha fica meio transparente pra ele aparecer por baixo
    let mira = null;
    const aponta = (a) => {
      if (a === mira) return;
      if (mira) mira.classList.remove('mira');
      mira = a;
      if (a) a.classList.add('mira');
      el.classList.toggle('mirando', !!a);
    };
    // segurada perto da borda de cima ou de baixo, a página rola por baixo dela: da ficha
    // no rodapé até o ✔ lá em cima, numa nota comprida, sem ter outro dedo pra rolar
    const BORDA = 80,
      RAPIDO = 16; // px da borda onde começa a rolar; px por quadro, no talo
    let rola = 0;
    // a cada quadro com a ficha na mão, perto da borda, a página rola por baixo dela
    const rolaBorda = () => {
      if (!pega) return;
      // quanto rolar: de -1 (no talo pra cima) a 1 (no talo pra baixo), 0 longe das bordas
      let v = 0;
      if (pega.andou && pega.y < BORDA) v = -(BORDA - pega.y) / BORDA;
      else if (pega.andou && pega.y > innerHeight - BORDA) v = (pega.y - innerHeight + BORDA) / BORDA;
      if (v) {
        const antes = scrollY;
        scrollBy(0, Math.round(Math.max(-1, Math.min(1, v)) * RAPIDO));
        if (scrollY !== antes) aponta(mirado());
      }
      rola = requestAnimationFrame(rolaBorda);
    };
    // nada de ler layout entre tirar o segura e pôr o engole: a leitura fixaria a ficha
    // opaca no meio do caminho e ela piscava inteira antes de sumir
    const engole = (alvo) => {
      const r = alvo.getBoundingClientRect(),
        tranco = alvo.matches('#mineRows .dupla > button.ico') ? 'tocou' : 'engoliu';
      el.classList.remove('segura');
      aponta(null);
      el.style.left = r.left + r.width / 2 - D / 2 + 'px';
      el.style.top = r.top + r.height / 2 - D / 2 + 'px';
      el.style.setProperty('--rot', (rotAgora() + 160).toFixed(1) + 'deg');
      el.classList.add('engole');
      // o clique vem já, ainda dentro do gesto: copiar pro clipboard e abrir o zap só valem com o dedo acabando de sair
      alvo.click();
      // o botão dá o tranco de quem recebeu: o ✔ e o copiar pix com o toque deles, o resto um pulinho
      alvo.classList.remove(tranco);
      void alvo.offsetWidth;
      alvo.classList.add(tranco);
      alvo.addEventListener('animationend', () => alvo.classList.remove(tranco), { once: true });
      // entrou, some; volta a cair da próxima vez que a pessoa chegar no fim da página.
      // O relógio de reserva é pra quando a transição não roda (aba escondida)
      const some = () => {
        el.removeEventListener('transitionend', apagou);
        clearTimeout(reserva);
        el.classList.add('fora');
        ficha.rejoga();
      };
      const apagou = (e) => {
        if (e.propertyName === 'opacity') some();
      };
      el.addEventListener('transitionend', apagou);
      const reserva = setTimeout(some, 900);
    };
    el.addEventListener('animationend', () => {
      // pousada, larga as classes do voo: a cambalhota vence o pousou no CSS e rejogava a cada toque
      if (el.classList.contains('voou')) {
        el.classList.remove('voou', 'cambalhota', 'requica');
        el.classList.add('pousou');
      }
    });
    el.addEventListener('dragstart', (e) => e.preventDefault());
    // no iOS o preventDefault do pointerdown não segura a seleção do toque longo; o do
    // touchstart segura. Só com ela pousada: voando ela nem pega toque (pointer-events)
    el.addEventListener(
      'touchstart',
      (e) => {
        if (el.classList.contains('pousou')) e.preventDefault();
      },
      { passive: false },
    );
    el.addEventListener('pointerdown', (e) => {
      if (!el.classList.contains('pousou')) return;
      e.preventDefault();
      // pega até voando: a mão para ela
      cancelAnimationFrame(voo);
      const b = el.getBoundingClientRect(),
        cx = b.left + b.width / 2,
        cy = b.top + b.height / 2;
      if (!el.classList.contains('solta')) {
        document.body.appendChild(el);
        el.classList.remove('largada');
        el.classList.add('solta');
      }
      el.style.left = cx - D / 2 + 'px';
      el.style.top = cy - D / 2 + 'px';
      // a leitura firma a ficha no body antes do segura: sem ela, mudar de pai pula a transição e ela sobe de estalo
      void el.offsetWidth;
      el.classList.add('segura');
      pega = {
        dx: e.clientX - (cx - D / 2), // o dedo visto do canto da ficha: ela vai presa por esse ponto
        dy: e.clientY - (cy - D / 2),
        x: e.clientX,
        y: e.clientY,
        x0: e.clientX,
        y0: e.clientY,
        rot: rotAgora(),
        andou: false,
        rastro: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }],
      };
      el.setPointerCapture(e.pointerId);
      cancelAnimationFrame(rola);
      rola = requestAnimationFrame(rolaBorda);
    });
    el.addEventListener('pointermove', (e) => {
      if (!pega) return;
      el.style.left = e.clientX - pega.dx + 'px';
      el.style.top = e.clientY - pega.dy + 'px';
      pega.rot += (e.clientX - pega.x) * ROLA;
      el.style.setProperty('--rot', pega.rot.toFixed(1) + 'deg');
      pega.x = e.clientX;
      pega.y = e.clientY;
      pega.rastro.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      while (pega.rastro.length > 2 && e.timeStamp - pega.rastro[0].t > 90) pega.rastro.shift();
      if (!pega.andou) pega.andou = Math.hypot(e.clientX - pega.x0, e.clientY - pega.y0) > ARRASTO;
      if (pega.andou) aponta(mirado());
    });
    // parada, a ficha volta pro papel no ponto em que ficou: presa na tela ela ficava
    // boiando por cima de tudo, andando junto com a rolagem
    const assenta = () => {
      const vx = parseFloat(el.style.left),
        vy = parseFloat(el.style.top);
      if (!Number.isFinite(vx) || !Number.isFinite(vy)) return;
      if (el.parentElement !== casa) casa.insertBefore(el, depois);
      el.classList.remove('solta');
      el.classList.add('largada');
      const c = casa.getBoundingClientRect();
      el.style.setProperty('--dx', '0px');
      el.style.setProperty('--dy', '0px');
      el.style.left = Math.round(vx - c.left) + 'px';
      el.style.top = Math.round(vy - c.top) + 'px';
    };
    const solta = (e) => {
      if (!pega) return;
      // o embalo é o da mão nos últimos 90 ms: parada antes de largar, ela fica. Vale o
      // último ponto do dedo, não o do evento: o pointercancel pode chegar sem coordenada
      const ps = pega.rastro.filter((p) => e.timeStamp - p.t <= 90),
        p0 = ps[0],
        dt = p0 ? Math.max(16, e.timeStamp - p0.t) : 1;
      let vx = p0 ? (pega.x - p0.x) / dt : 0,
        vy = p0 ? (pega.y - p0.y) / dt : 0; // px por ms
      // pointercancel é o sistema tomando o gesto, não a pessoa soltando: não aperta nada
      const alvo = e.type === 'pointerup' && pega.andou ? mirado() : null;
      pega = null;
      cancelAnimationFrame(rola);
      // em cima de um botão, a mão que desacelera mirando ainda conta como largar
      if (alvo && Math.hypot(vx, vy) < 1.2) return engole(alvo);
      el.classList.remove('segura');
      aponta(null);
      if (Math.hypot(vx, vy) < ARREMESSO) return assenta(); // devagar: fica onde parou
      // arremesso: sai mais rápido que a mão e segue reto com gravidade, girando no
      // mesmo sentido em que rolava, até sair da tela
      vx *= 1.8;
      vy *= 1.8;
      let x = parseFloat(el.style.left),
        y = parseFloat(el.style.top),
        rot = rotAgora(),
        t = performance.now();
      const giro = vx * ROLA;
      const passo = (agora) => {
        const d = Math.min(40, agora - t);
        t = agora;
        vy += 0.0025 * d;
        x += vx * d;
        y += vy * d;
        rot += giro * d;
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.style.setProperty('--rot', rot.toFixed(1) + 'deg');
        if (x < -D * 2 || x > innerWidth + D || y > innerHeight + D || y < -innerHeight) {
          el.classList.add('fora');
          return;
        }
        voo = requestAnimationFrame(passo);
      };
      voo = requestAnimationFrame(passo);
    };
    el.addEventListener('pointerup', solta);
    el.addEventListener('pointercancel', solta);
    ficha.rejoga = () => {
      clearTimeout(aviso);
      cancelAnimationFrame(voo);
      jogada = marcada = false;
      pega = null;
      aponta(null);
      if (el.parentElement !== casa) casa.insertBefore(el, depois);
      el.classList.remove('voou', 'pousou', 'solta', 'largada', 'segura', 'fora', 'engole');
      confere();
    };
  })();
  // uma seção só anima quando chega na tela; a fila cuida da ordem de cima pra baixo
  let olhoSec = null;
  function armaOlho() {
    if (!('IntersectionObserver' in window)) {
      anim.naTela = { mine: true, itens: true, settle: true };
      return;
    }
    if (olhoSec) olhoSec.disconnect();
    olhoSec = new IntersectionObserver(
      (es) => {
        let mudou = false;
        for (const e of es) {
          if (!e.isIntersecting) continue;
          const k = { mine: 'mine', itemsSec: 'itens', settle: 'settle' }[e.target.id];
          if (k && !anim.naTela[k]) {
            anim.naTela[k] = true;
            mudou = true;
          }
          if (olhoSec) olhoSec.unobserve(e.target);
        }
        if (mudou) render();
      },
      { threshold: 0.08 },
    );
    for (const id of ['#mine', '#itemsSec', '#settle']) olhoSec.observe($(id));
  }
  /** nota nova (outro evento, outra pessoa): tudo volta pra fila e espera a tela de novo */
  function rearmaAnims() {
    anim.cutucas.forEach(clearTimeout);
    anim = novaNota();
    const ih = $('#itemsHead');
    ih.classList.remove('pisca', 'suave');
    delete ih.dataset.pisca;
    ih.style.removeProperty('--ad');
    armaOlho();
  }
  armaOlho();
  let tt;
  function toast(msg, ms = 3500, cls = '') {
    const t = $('#toast');
    t.textContent = msg;
    // tira a classe e mede antes de pôr de novo: aviso em cima de aviso recomeça a subida
    t.className = 'toast';
    void t.offsetWidth;
    t.className = 'toast show' + (cls ? ' ' + cls : '');
    clearTimeout(tt);
    tt = setTimeout(() => t.classList.replace('show', 'sai'), ms);
  }

  // #endregion
  // #region código de barras
  // ---------- código de barras (Code 128 C) ----------
  function code128Widths(digits) {
    const P =
      '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232'.split(
        ' ',
      );
    const codes = [105];
    for (let i = 0; i < digits.length; i += 2) codes.push(+digits.slice(i, i + 2));
    codes.push(codes.reduce((a, c, i) => a + c * (i || 1), 0) % 103);
    return codes.map((c) => P[c]).join('') + '2331112';
  }
  (function barcode() {
    const widths = code128Widths('420420420420');
    let x = 0,
      rects = '';
    for (let i = 0; i < widths.length; i++) {
      const w = +widths[i];
      if (i % 2 === 0) rects += `<rect x="${x}" y="0" width="${w}" height="40"/>`;
      x += w;
    }
    // eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()
    $('#bars').innerHTML =
      `<svg viewBox="0 0 ${x} 40" preserveAspectRatio="none" fill="#222" aria-hidden="true">${rects}</svg>`;
  })();

  // #endregion
  // #region início
  // ---------- início ----------
  // colar outro link de evento na mesma aba: mudar a query já recarrega a página sozinho
  atualizaBolinha();
  atualizaCodigo();
  desligaEsquecidos();
  (async () => {
    // ?senha= é o nome antigo do parâmetro: link velho no zap continua abrindo
    const q = new URLSearchParams(location.search);
    const c = q.get('evento') || q.get('senha');
    const quem = q.get('quem'),
      cobra = q.get('cobra');
    if (quem && /^[a-z0-9]{1,32}$/.test(quem)) quemDoLink = quem;
    if (cobra && /^[a-z0-9]{1,32}$/.test(cobra)) cobraDoAviso = cobra;
    // o nome digitado no cartão de um evento aberto: o endereço já sai do ?novo=, e recarregar não cria mais um
    const novo = (q.get('novo') || '').trim().toLowerCase();
    if (novo) {
      history.replaceState(null, '', location.pathname);
      try {
        return await enterRoom(novo, true, q.get('turma') || '');
      } catch (e) {
        return showGate(e.message);
      }
    }
    if (c) {
      const code = c.trim().toLowerCase(),
        id = await sha(code);
      // o endereço sempre carrega o código: recarregar um evento que o aparelho conhece não é entrar de novo
      // (e, se ele sumiu do banco, cai no "Sumiu!" com a cópia, não no "Criar …?")
      if (DB && gaveta(roomKey(id)).code === code) return openGroup(code, id);
      try {
        return await enterRoom(code);
      } catch (e) {
        return showGate(e.message);
      }
    }
    showGate();
  })();
  // #endregion
})();
