// as impressões do tô lisa pro Estúdio Térmica (44 mm). cada uma: itens empilhados [item, espaço depois]
const PX = 3.7795, Wmm = 44, W = Wmm * PX, CX = w => Math.round((W - w) / 2);
const T = (s, z, o = {}) => ({ t: 'text', s, z, f: 'VT323', b: 0, a: 'center', x: 6, w: W - 12, ...o });
const TL = (s, s2, z = 12, o = {}) => ({ t: 'tl', s, s2, z, f: 'VT323', b: 0, th: 1, st: 'dotted', x: 6, w: W - 12, ...o });
const L = (st = 'dashed', th = 2) => ({ t: 'line', th, st, h: th + 8, x: 6, w: W - 12 });
const IMG = (w, th = 128) => ({ t: 'img', src: 'DIVA', w, h: w, m: 'd', th, x: CX(w) });
const QR = (s, w) => ({ t: 'qr', s, w, h: w, x: CX(w) });
const M = 2, Tm = (s, z, o = {}) => T(s, z, { x: M, w: W - 2 * M, ...o }), TLm = (s, s2, z = 12, o = {}) => TL(s, s2, z, { x: M, w: W - 2 * M, ...o }), Lm = (st = 'dashed', th = 2) => ({ ...L(st, th), x: M, w: W - 2 * M });
const ARQ = (arq, crop, w, h, th = 128) => ({ t: 'img', src: 'ARQ:' + arq, crop, w, h, m: 'd', th, x: CX(w) });
const SITE = 'https://tolisa.com.br/';
const EVENTO = 'https://tolisa.com.br/?evento=m89819';
const CHAVE = { key: 'fernando@exemplo.com', nm: 'FERNANDO', city: 'RECIFE' };

module.exports = { Wmm, W, PX, layouts: [
  { nome: 'nota', titulo: 'a nota (quem deve quem)', itens: [
    [IMG(64), 4], [T('TÔ LISA', 34, { b: 1 }), 0], [T('pra quem eu devo?', 13), 4],
    [T('EVENTO CHURRAS DE SÁBADO', 12), 2], [L(), 6],
    [T('*** MINHA CONTA ***', 15), 4], [TL('EU DEVO', 'R$ 82,18', 14, { b: 1 }), 2], [TL('FERNANDO', 'R$ 82,18'), 6],
    [TL('8 ITENS', 'R$ 390,05', 12, { st: 'solid' }), 8],
    [T('*** FALTA PAGAR ***', 15), 4], [TL('CHARLES → FERNANDO', 'R$ 82,18', 12, { b: 1 }), 2],
    [TL('YOHAN → FERNANDO', 'R$ 42,39'), 6], [L(), 6],
    [T('* * *\nDIVA QUE É DIVA\nPAGA EM DIA.\n* * *', 13), 6],
    [{ t: 'bar', s: '420420420420', fmt: 'CODE128', w: 128, h: 34, x: CX(128) }, 2],
    [T('SINCRONIZADO 10/12/2026', 10), 8], [QR(EVENTO, 64), 0], [T('tolisa.com.br', 12), 0],
  ] },
  { nome: 'comanda', titulo: 'a comanda', itens: [
    [Tm('COMANDA', 40, { b: 1 }), 0], [Tm('CHURRAS DE SÁBADO · 8 ITENS', 14), 2], [Lm('solid', 2), 6],
    [TLm('PICANHA', '155,45', 15, { b: 1 }), 0], [TLm('pagou Fernando', 'entre os 3', 11, { th: 0 }), 5],
    [TLm('CARVÃO', '33,56', 15, { b: 1 }), 0], [TLm('pagou Fernando', 'entre os 3', 11, { th: 0 }), 5],
    [TLm('PÃO DE ALHO', '20,80', 15, { b: 1 }), 0], [TLm('pagou Fernando', 'entre os 3', 11, { th: 0 }), 5],
    [TLm('UBER DA IDA', '44,79', 15, { b: 1 }), 0], [TLm('pagou Fernando', 'entre os 3', 11, { th: 0 }), 5],
    [TLm('LINGUIÇA', '32,76', 15, { b: 1 }), 0], [TLm('pagou Yohan', 'entre os 3', 11, { th: 0 }), 5],
    [TLm('UBER DA VOLTA', '54,87', 15, { b: 1 }), 0], [TLm('pagou Yohan', 'entre os 3', 11, { th: 0 }), 5],
    [TLm('GELO', '29,67', 15, { b: 1 }), 0], [TLm('pagou Charles', 'entre os 3', 11, { th: 0 }), 5],
    [TLm('FAROFA E VINAGRETE', '18,15', 15, { b: 1 }), 0], [TLm('pagou Charles', 'entre os 3', 11, { th: 0 }), 5],
    [Lm(), 6], [TLm('TOTAL', 'R$ 390,05', 22, { b: 1, st: 'solid' }), 8],
    [{ ...Tm('QUEM GASTOU QUANTO', 14, { b: 1, inv: 1 }) }, 4],
    [Tm('QUEM       PAGOU   PARTE    SALDO\nFERNANDO  254,60  130,03  +124,57\nYOHAN      87,63  130,02   -42,39\nCHARLES    47,82  130,00   -82,18', 12, { a: 'left' }), 4], [Lm(), 6],
    [TLm('CHARLES → FERNANDO', '82,18', 14, { b: 1 }), 1], [TLm('YOHAN → FERNANDO', '42,39', 14, { b: 1 }), 6],
    [Tm('Diva que é diva paga em dia.', 13), 0],
  ] },
  { nome: 'cobranca', titulo: 'a cobrança com pix (em lote)', bt: 'devedor;valor\nCharles;82,18\nYohan;42,39', itens: [
    [IMG(48), 2], [T('{devedor},', 24, { b: 1 }), 0], [T('VOCÊ ME DEVE', 14), 2],
    [T('R$ {valor}', 26, { b: 1, inv: 1 }), 6],
    [{ t: 'pix', ...CHAVE, amt: '{valor}', tx: 'TOLISA', w: 112, h: 112, x: CX(112) }, 2],
    [T('aponta a câmera do banco', 11), 0], [T('pix pro FERNANDO', 12, { b: 1 }), 6], [L(), 6],
    [T('Paga logo, meu bem.\nO pix tá aberto, minha flor.', 12), 4], [T('tô lisa · churras de sábado', 10), 0],
  ] },
  { nome: 'pago', titulo: 'o recibo de pago (em lote)', bt: 'de;pra;valor\nCharles;Fernando;82,18\nYohan;Fernando;42,39', itens: [
    [T('RECIBO', 22, { b: 1 }), 2], [L('solid', 1), 8], [T('PAGO', 44, { b: 1, inv: 1 }), 8],
    [T('{de}', 20, { b: 1 }), 0], [T('pagou pro', 12), 0], [T('{pra}', 20, { b: 1 }), 6],
    [TL('VALOR', 'R$ {valor}', 16, { b: 1 }), 2], [TL('EVENTO', 'CHURRAS DE SÁBADO', 12), 2], [TL('DATA', '{data}', 12), 10],
    [TL('assinatura', '', 12, { st: 'solid' }), 10], [L(), 6],
    [T('Conta paga, amizade longa.', 12), 2], [T('tô lisa · quem me deve?', 10), 0],
  ] },
  { nome: 'mesa', titulo: 'a plaquinha de mesa', itens: [
    [T('TÔ LISA', 34, { b: 1 }), 0], [T('quem me deve?', 15), 6], [T('CHURRAS DE SÁBADO', 16, { b: 1, inv: 1 }), 8],
    [QR(EVENTO, 132), 6], [T('1. aponta a câmera\n2. diz quem é você\n3. anota o que pagou', 13, { a: 'left', x: 14, w: W - 20 }), 6],
    [L(), 6], [T('a conta se faz sozinha.\nsem app, sem cadastro.', 12), 4], [T('tolisa.com.br', 14, { b: 1 }), 0],
  ] },
  { nome: 'divulga-a', titulo: 'divulgação A · cartaz', itens: [
    [IMG(96, 140), 2], [Tm('tô lisa', 48, { b: 1 }), 0], [Tm('quem me deve?', 20, { b: 1, inv: 1, x: 18, w: W - 36 }), 8],
    [Tm('pagando pix\npra galera?', 18), 2], [Tm('entra na conta.', 18, { b: 1 }), 8],
    [QR(SITE, 120), 2], [Tm('aponta a câmera', 13), 6], [Lm(), 6],
    [Tm('sem app · sem cadastro\ndivide e cobra sozinho', 13), 6], [Tm('tolisa.com.br', 22, { b: 1 }), 0],
  ] },
  { nome: 'divulga-b', titulo: 'divulgação B · lambe', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [IMG(110, 140), 4],
    [Tm('to ficando não-verbal\n(sem verba)', 15, { b: 1 }), 8],
    [Tm('fez o pix da galera\ne ninguém te pagou?', 15), 4], [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6],
    [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'lambe-1', titulo: '1 · mínimo', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 10], [Tm('tô\nlisa', 64, { b: 1 }), 4], [Tm('quem me deve?', 20, { b: 1, inv: 1, x: 14, w: W - 28 }), 10],
    [QR(SITE, 140), 4], [Tm('tolisa.com.br', 20, { b: 1 }), 10], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0],
  ] },
  { nome: 'lambe-2', titulo: '2 · curto', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8], [IMG(84, 140), 4], [Tm('fez o pix da galera\ne ninguém te pagou?', 16), 4], [Tm('tô lisa', 46, { b: 1 }), 6],
    [QR(SITE, 112), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 8], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'lambe-3', titulo: '3 · médio (o de antes)', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [IMG(110, 140), 4], [Tm('to ficando não-verbal\n(sem verba)', 15, { b: 1 }), 8],
    [Tm('fez o pix da galera\ne ninguém te pagou?', 15), 4], [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6],
    [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'lambe-4', titulo: '4 · mais texto', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [IMG(72, 140), 2], [Tm('tô lisa', 40, { b: 1 }), 0], [Tm('o divisor de gastos da galera', 13), 8],
    [Tm('fez o pix do churras,\ndo uber, do airbnb,\ne ninguém te pagou?', 14), 6],
    [Tm('COMO FUNCIONA', 15, { b: 1, inv: 1 }), 4],
    [Tm('1. cria o evento\n2. manda o link no zap\n3. cada um anota o que pagou\n4. a conta diz quem deve\n   quanto pra quem\n5. cobra no zap, recebe no pix', 12, { a: 'left' }), 6],
    [Lm(), 6], [Tm('Pendura não, meu bem.\nDiva que é diva paga em dia.', 13, { b: 1 }), 8],
    [QR(SITE, 100), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 0], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'lambe-5', titulo: '5 · muito texto', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 2],
    [Tm('PAGA LOGO, MEU BEM.', 14, { b: 1 }), 0], [Tm('FIADO SÓ AMANHÃ, MEU AMOR.', 13, { b: 1, inv: 1 }), 0],
    [Tm('NÃO ACEITO CHEQUE, VIU?', 14, { b: 1 }), 0], [Tm('BEBEU, PAGOU, MINHA FLOR.', 13, { b: 1, inv: 1 }), 0],
    [Tm('PENDURA NÃO, MEU BEM.', 14, { b: 1 }), 0], [Tm('O PIX TÁ ABERTO, MINHA FLOR.', 13, { b: 1, inv: 1 }), 0],
    [Tm('HOJE NÃO FIO, AMANHÃ SIM.', 14, { b: 1 }), 0], [Tm('QUEM DEVE, DEVE, MEU ANJO.', 13, { b: 1, inv: 1 }), 0],
    [Tm('DIVA QUE É DIVA PAGA EM DIA.', 14, { b: 1 }), 8],
    [IMG(80, 140), 2], [Tm('tô lisa', 44, { b: 1 }), 0], [Tm('quem me deve?', 18, { b: 1, inv: 1, x: 18, w: W - 36 }), 8],
    [Tm('racha a conta do rolê sem app\ne sem cadastro: cria o evento,\nmanda o link no zap, cada um\nanota o que gastou e a nota\ndiz quem deve quanto pra quem.\no pix sai copiado, a cobrança\nsai pronta pro zap.', 12, { a: 'left' }), 8],
    [QR(SITE, 100), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('to ficando não-verbal (sem verba)', 11), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l3-a', titulo: 'A · o 3 sem a frase', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [IMG(110, 140), 4], [Tm('to ficando não-verbal\n(sem verba)', 15, { b: 1 }), 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6],
    [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l3-b', titulo: 'B · faixa sem verba', itens: [
    [Tm('SEM VERBA · SEM VERBA', 17, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('SEM VERBA · SEM VERBA', 17, { b: 1, inv: 1 }), 8],
    [IMG(110, 140), 4], [Tm('to ficando não-verbal', 15, { b: 1, inv: 1 }), 8],
    [Tm('cobra pelo', 16), 0], [Tm('tô lisa', 48, { b: 1 }), 6],
    [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 8],
    [Tm('SEM VERBA · SEM VERBA', 17, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l3-c', titulo: 'C · legenda grande', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [IMG(96, 140), 4], [Tm('to ficando\nnão-verbal', 26, { b: 1 }), 2], [Tm('(sem verba)', 20, { b: 1, inv: 1, x: 24, w: W - 48 }), 10],
    [Tm('COBRA PELO TÔ LISA', 16, { b: 1 }), 6],
    [QR(SITE, 110), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l3-d', titulo: 'D · diva gigante', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 6],
    [IMG(150, 140), 2], [Tm('to ficando não-verbal (sem verba)', 11, { b: 1 }), 8],
    [Tm('cobra pelo', 15), 0], [Tm('tô lisa', 44, { b: 1 }), 0], [Tm('quem me deve?', 18, { b: 1, inv: 1, x: 18, w: W - 36 }), 8],
    [QR(SITE, 120), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l3-e', titulo: 'E · blocos', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [IMG(100, 140), 4], [Tm('to ficando não-verbal\n(sem verba)', 15, { b: 1 }), 8],
    [Tm('COBRA PELO', 22, { b: 1, inv: 1 }), 0], [Tm('tô lisa', 50, { b: 1 }), 0], [Tm('QUEM ME DEVE?', 22, { b: 1, inv: 1 }), 8],
    [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l4-1', titulo: '1 · o A sem a diva', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6],
    [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l4-2', titulo: '2 · cobra pelo (minúsculo)', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [Tm('cobra pelo', 14), 2],
    [Tm('tô lisa', 44, { b: 1 }), 8],
    [QR(SITE, 112), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l4-3', titulo: '3 · QR grande', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6],
    [QR(SITE, 132), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l4-4', titulo: '4 · QR ao lado do texto', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 8],
    [{ ...QR(SITE, 96), x: 4 }, 0], [{ ...Tm('aponta\na\ncâmera\n←', 15, { b: 1, a: 'center' }), x: W - 64, w: 62, junto: 1, dy: 10 }, 4],
    [Tm('tolisa.com.br', 18, { b: 1 }), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l4-5', titulo: '5 · sem verba?', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [Tm('SEM VERBA?', 30, { b: 1 }), 2], [Tm('cobra pelo', 15), 0], [Tm('tô lisa', 48, { b: 1 }), 6],
    [QR(SITE, 110), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l5-1', titulo: '1 · como está', itens: [
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 14, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6], [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA', 19, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'lambe-crescendo', titulo: '2 · crescendo', itens: [
    [Tm('TÔ LISA · TÔ LISA · TÔ LISA', 11, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 12, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 17, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE?', 18, { b: 1 }), 0], [Tm('TÔ LISA', 30, { b: 1, inv: 1 }), 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6], [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 8],
    [Tm('TÔ LISA · TÔ LISA', 17, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 12, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA · TÔ LISA', 11, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l5-3', titulo: '3 · faixa gigante', itens: [
    [Tm('TÔ LISA', 46, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 12, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA · TÔ LISA', 11, { b: 1, inv: 1 }), 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6], [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA · TÔ LISA', 11, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 12, { b: 1 }), 0], [Tm('TÔ LISA', 46, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l5-4', titulo: '4 · listras finas', itens: [
    [{ ...Lm('solid', 1), h: 1 + 8 }, 2], [{ ...Lm('solid', 5), h: 5 + 8 }, 2], [{ ...Lm('solid', 10), h: 10 + 8 }, 2], [Tm('TÔ LISA · TÔ LISA', 20, { b: 1, inv: 1 }), 2], [{ ...Lm('solid', 10), h: 10 + 8 }, 2], [{ ...Lm('solid', 5), h: 5 + 8 }, 2], [{ ...Lm('solid', 1), h: 1 + 8 }, 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6], [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [{ ...Lm('solid', 1), h: 1 + 8 }, 2], [{ ...Lm('solid', 5), h: 5 + 8 }, 2], [{ ...Lm('solid', 10), h: 10 + 8 }, 2], [Tm('TÔ LISA · TÔ LISA', 20, { b: 1, inv: 1 }), 2], [{ ...Lm('solid', 10), h: 10 + 8 }, 2], [{ ...Lm('solid', 5), h: 5 + 8 }, 2], [{ ...Lm('solid', 1), h: 1 + 8 }, 4], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'lambe-faixas', titulo: '5 · alternando tamanhos', itens: [
    [Tm('TÔ LISA', 26, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? · QUEM ME DEVE?', 11, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA · TÔ LISA', 12, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE?', 22, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA', 17, { b: 1, inv: 1 }), 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6], [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('TÔ LISA · TÔ LISA', 17, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE?', 22, { b: 1 }), 0], [Tm('TÔ LISA · TÔ LISA · TÔ LISA', 12, { b: 1, inv: 1 }), 0], [Tm('QUEM ME DEVE? · QUEM ME DEVE?', 11, { b: 1 }), 0], [Tm('TÔ LISA', 26, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'l5-6', titulo: '6 · bloco preto alto', itens: [
    [{ ...Tm('TÔ LISA\nQUEM ME DEVE?\nTÔ LISA', 20, { b: 1, inv: 1 }) }, 0], [Tm('QUEM ME DEVE? QUEM ME DEVE?', 13, { b: 1 }), 8],
    [Tm('COBRA PELO', 15, { b: 1 }), 0], [Tm('tô lisa', 44, { b: 1 }), 6], [QR(SITE, 104), 2], [Tm('tolisa.com.br', 18, { b: 1 }), 2], [Tm('sem app · sem cadastro', 12), 8],
    [Tm('QUEM ME DEVE? QUEM ME DEVE?', 13, { b: 1 }), 0], [Tm('TÔ LISA\nQUEM ME DEVE?\nTÔ LISA', 20, { b: 1, inv: 1 }), 0], [Tm('✂ - - - - - - - - - - - - - -', 12), 0],
  ] },
  { nome: 'lb-og3', titulo: 'lambe da prévia · com o Lula', itens: [[{ ...ARQ(require('path').join(__dirname, 'lambes/og3.jpg'), null, W - 4, Math.round((W - 4) * 1187 / 642)), x: 2, fx: 'grayscale(1) brightness(1.2) contrast(1.6)' }, 0]] },
  { nome: 'lb-og4', titulo: 'lambe da prévia · diva no meio', itens: [[{ ...ARQ(require('path').join(__dirname, 'lambes/og4.jpg'), null, W - 4, Math.round((W - 4) * 1186 / 642)), x: 2, fx: 'grayscale(1) brightness(1.2) contrast(1.6)' }, 0]] },
  { nome: 'lb-og5', titulo: 'lambe da prévia · gato e 😳', itens: [[{ ...ARQ(require('path').join(__dirname, 'lambes/og5.jpg'), null, W - 4, Math.round((W - 4) * 1188 / 642)), x: 2, fx: 'grayscale(1) brightness(1.2) contrast(1.6)' }, 0]] },
  { nome: 'lb-og6', titulo: 'lambe da prévia · racha a conta', itens: [[{ ...ARQ(require('path').join(__dirname, 'lambes/og6.jpg'), null, W - 4, Math.round((W - 4) * 1188 / 642)), x: 2, fx: 'grayscale(1) brightness(1.2) contrast(1.6)' }, 0]] },
  { nome: 'lb-inicio', titulo: 'lambe da prévia · tô lisa', itens: [[{ ...ARQ(require('path').join(__dirname, 'lambes/inicio.jpg'), null, W - 4, Math.round((W - 4) * 1159 / 467)), x: 2, fx: 'grayscale(1) brightness(1.2) contrast(1.6)' }, 0]] },
] };
