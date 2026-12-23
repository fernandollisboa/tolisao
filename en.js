// o tô lisa em inglês: lá ele se chama flat broke. Só baixa quem escolheu inglês (a região "língua" do app.js).
// A chave é a frase em português como está no código, com {} no lugar de cada valor; o inglês é outra frase com os {}
// na mesma ordem, ou uma função dos valores quando tem plural ou a ordem muda. Piada não se traduz, se reescreve.
// Faltou uma, sobrou uma ou os {} não batem: o specs/unidade/ingles.test.mjs diz qual
/** @type {any} */ (window).TEXTOS_EN = {
  // ---------- o index.html ----------
  'tô lisa · quem me deve?': 'flat broke · who owes me?',
  'tô lisa': 'flat broke',
  'quem me deve?': 'who owes me?',
  instalar: 'install',
  Evento: 'Event',
  'Minha conta': 'My tab',
  'ver itens': 'see items',
  '0 itens': '0 items',
  '0,00': '0.00',
  'Falta pagar': 'Still owed',
  'Valeu, meu bem!': 'Thanks, darling!',
  'tema: papel': 'theme: paper',
  privacidade: 'privacy',
  cartão: 'card',
  'Mandar no zap': 'Send on WhatsApp',
  'mandar no zap': 'send on WhatsApp',
  Anotar: 'Add',
  'anotar um gasto': 'add an expense',
  'O quê?': 'What for?',
  'jeito de dividir': 'how to split',
  igual: 'evenly',
  'partes diferentes': 'different shares',
  voltar: 'back',

  // ---------- tema e rodapé ----------
  'tema: {}': 'theme: {}',
  papel: 'paper',
  neon: 'neon',
  grafite: 'graphite',
  celular: 'phone',
  'Carregando…': 'Loading…',
  'Sincronizado {} {}': 'Synced {} {}',
  'Offline · {}': 'Offline · {}',
  'a rede não respondeu': 'no answer from the network',

  // ---------- os itens ----------
  'minha parte {}': 'my share {}',
  'minha parte': 'my share',
  'já paguei': 'already paid',
  'já recebi': 'already received',
  'me perdoaram': 'forgiven for me',
  perdoei: 'I forgave',
  'me devem': "I'm owed",
  'eu devo': 'I owe',
  'tudo quite': 'all settled',

  // ---------- datas ----------
  agora: 'just now',
  hoje: 'today',
  ontem: 'yesterday',
  'há {} dias': '{} days ago',
  'há 1 semana': 'a week ago',
  'há {} semanas': '{} weeks ago',
  'em {}': 'in {}',
  'em {} de {}': 'in {} {}',
};
