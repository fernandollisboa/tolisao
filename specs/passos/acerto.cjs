const fs = require('fs');
const { Given, When, Then, expect, AGORA, leQr, sincroniza } = require('./_mundo.cjs');

const num = t => Number(t.replace(/[^\d,]/g, '').replace(',', '.'));
const linhasDoAcerto = p => p.$$eval('#settle .row:not(.paid)', l => l.map(r => {
  const [quem, pra] = r.querySelector('.l').textContent.split('→').map(s => s.trim());
  return { quem, 'paga pra': pra, valor: r.querySelector('.num').textContent.trim() }; }));
const minhaLinha = (p, nome) => p.$$eval('#mineRows .row.sub', (l, nome) => {
  const r = l.find(r => r.querySelector('.nm')?.textContent === nome); return r ? r.querySelector('.num').textContent : null; }, nome);

Then('falta pagar:', async ({ mundo }, tabela) => { await expect.poll(() => linhasDoAcerto(mundo.p)).toEqual(tabela.hashes()); });
Then('a minha linha no acerto é {string}', async ({ mundo }, txt) => { await expect(mundo.p.locator('#settle .row.mine .l')).toHaveText(txt); });
// pelo nome que o leitor de tela lê: o que está na tela troca letra a letra
Then('o Falta pagar se chama {string}', async ({ mundo }, nome) => { await expect(mundo.p.locator('#settleHead')).toHaveAccessibleName(nome); });
Then('o Falta pagar não tem botão nenhum', async ({ mundo }) => { await expect(mundo.p.locator('#settle button')).toHaveCount(0); });

// o começo do recado: "tudo quite!" não pode passar por "Lia, tudo quite!"
Then('Minha conta diz {string}', async ({ mundo }, txt) => {
  await expect(mundo.p.locator('#mineRows .quite')).toHaveText(new RegExp('^\\s*' + txt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});
Then('Minha conta diz {string} R$ {num}', async ({ mundo }, titulo, valor) => {
  const topo = mundo.p.locator('#mineRows .row:not(.sub)').first();
  await expect(topo.locator('.l')).toHaveText(titulo);
  expect(num(await topo.locator('.num').textContent())).toBe(valor);
});
Then('eu devo R$ {num} pro/pra {word}', async ({ mundo }, valor, nome) => { await expect.poll(async () => num(await minhaLinha(mundo.p, nome) || '')).toBe(valor); });
Then('o/a {word} me deve R$ {num}', async ({ mundo }, nome, valor) => { await expect.poll(async () => num(await minhaLinha(mundo.p, nome) || '')).toBe(valor); });
Then('eu vejo {int} botão/botões de quitar em Minha conta', async ({ mundo }, n) => { await expect(mundo.p.locator('#mineRows [data-settle]')).toHaveCount(n); });

Then('o subtítulo diz {string}', async ({ mundo }, txt) => { await expect(mundo.p.locator('#tagline')).toHaveText(txt); });

const quita = async (p, fecha) => { await p.click('#mineRows [data-settle]'); await p.click('#okBtn'); await p.click(fecha); };
When('eu toco no paguei da primeira linha de Minha conta', async ({ mundo }) => { await mundo.p.click('#mineRows [data-settle]'); });
When('eu troco o valor por R$ {num}', async ({ mundo }, valor) => { await mundo.p.fill('#quitaValor', valor.toFixed(2)); });
Then('o cartão pergunta {string} com o botão {string}', async ({ mundo }, titulo, botao) => {
  await expect(mundo.p.locator('#overlayBox h2')).toHaveText(titulo);
  await expect(mundo.p.locator('#okBtn')).toHaveText(botao);
});
// o cartão depois do paguei (ou do quitei) oferece o zap
When('eu aviso no zap', async ({ mundo }) => { await mundo.p.click('#waAviso'); });
When('eu quito a primeira linha de Minha conta', async ({ mundo }) => { await quita(mundo.p, '#quitOk'); });
When('eu quito a primeira linha de Minha conta e aviso no zap', async ({ mundo }) => { await quita(mundo.p, '#waAviso'); });
const pago = (p, txt) => p.locator('#settle .row.paid').filter({ has: p.locator('.n', { hasText: txt }) });
// os três toques no carimbo. O render do sync pode trocar o carimbo bem no meio de um deles, e aí o navegador não conta
// esse toque: a pessoa toca de novo, e aqui também (o 1 s passa dos 600 ms em que o app soma os toques)
const tocaTresVezes = (p, selo) => expect(async () => {
  const cartao = p.locator('#okBtn'); if (await cartao.isVisible()) return;
  await selo.click({ clickCount: 3, timeout: 1000 }); await cartao.waitFor({ timeout: 1000 });
}).toPass({ timeout: 15000 });
const desfaz = (p, txt) => tocaTresVezes(p, pago(p, txt).locator('[data-undo]'));
Then('nenhum cartão abre', async ({ mundo }) => { await expect(mundo.p.locator('#overlay')).toBeHidden(); });
When('eu desfaço o pagamento {string}', async ({ mundo }, txt) => { await desfaz(mundo.p, txt); await mundo.p.click('#okBtn'); });
Then('o pagamento {string} está carimbado {string}', async ({ mundo }, txt, selo) => { await expect(pago(mundo.p, txt).locator('.stamp', { hasText: selo })).toHaveCount(1); });
Then('o pagamento {string} continua carimbado', async ({ mundo }, txt) => {
  const selo = pago(mundo.p, txt).locator('.stamp');
  await expect(selo).toBeVisible(); await expect(selo).toHaveText('PAGO');
});
Then('nenhum pagamento está carimbado', async ({ mundo }) => { await expect(mundo.p.locator('#settle .row.paid')).toHaveCount(0); });
Then('o zap abre com a mensagem:', async ({ mundo }, txt) => {
  await expect.poll(() => mundo.p.evaluate(() => window.__aberto ? decodeURIComponent(window.__aberto.split('text=')[1]).replace(/\u00a0/g, ' ').trim() : null))
    .toBe(txt.replace('{site}', mundo.base).trim());
  // pelo wa.me n\u00e3o: ele redireciona pra c\u00e1 trocando emoji astral (\ud83e\uddfe \ud83d\udcb8 \ud83d\udc49) por U+FFFD
  expect(await mundo.p.evaluate(() => window.__aberto)).toContain('https://api.whatsapp.com/send?text=');
});

When('eu cobro o/a {word} no zap', async ({ mundo }, nome) => {
  await mundo.p.evaluate(() => { window.__aberto = null; });
  await mundo.p.locator('#mineRows .row.sub').filter({ has: mundo.p.locator('.nm', { hasText: nome }) }).locator('[data-cobra]').click();
});
// sem número: o zap abre na escolha de contato, e a pessoa escolhe quem
Then('o zap abre na escolha de contato', async ({ mundo }) => {
  await expect.poll(() => mundo.p.evaluate(() => window.__aberto)).toBeTruthy();
  expect(await mundo.p.evaluate(() => new URL(window.__aberto).searchParams.get('phone'))).toBeNull();
  await expect(mundo.p.locator('#overlay')).toBeHidden();
});
When('eu toco em copiar pix', async ({ mundo }) => { await mundo.p.click('#mineRows [data-pix]'); });
When('eu toco em copiar pix no cartão', async ({ mundo }) => { await mundo.p.click('#overlayBox #quitaPix'); });
Then('o cartão continua aberto', async ({ mundo }) => { await expect(mundo.p.locator('#quitaValor')).toBeVisible(); });
Then('o cartão não tem copiar pix', async ({ mundo }) => {
  await expect(mundo.p.locator('#quitaValor')).toBeVisible(); await expect(mundo.p.locator('#overlayBox [data-pix]')).toHaveCount(0);
});
// as chaves se buscam de novo a cada 30s: o relógio anda até lá com o banco sem responder.
// Depois da falha a nota se redesenha na hora; os 300ms são folga pra esse redesenho
When('a rede engasga quando o app busca as chaves pix de novo', async ({ mundo }) => {
  await mundo.p.locator('#mineRows [data-pix]').waitFor();
  mundo.banco.pixFora = true;
  await mundo.p.context().clock.runFor(30000);
  await expect.poll(() => mundo.banco.pixFalhas || 0).toBeGreaterThan(0);
  await mundo.p.waitForTimeout(300);
});
Then('fica copiado o pix copia e cola:', async ({ mundo }, txt) => { await expect.poll(() => mundo.p.evaluate(() => window.__copiado)).toBe(txt.trim()); });
// lê do pix copia e cola o valor (campo 54) e o nome de quem recebe (59); o formato em si é do pix.test.mjs
const campos = (br) => { const c = {}; for (let i = 0; i + 4 <= br.length; ) { const n = +br.slice(i + 2, i + 4); c[br.slice(i, i + 2)] = br.slice(i + 4, i + 4 + n); i += 4 + n; } return c; };
Then('o pix copiado é de R$ {num} pro/pra {word}', async ({ mundo }, valor, nome) => {
  await expect.poll(() => mundo.p.evaluate(() => window.__copiado)).toBeTruthy();
  const c = campos(await mundo.p.evaluate(() => window.__copiado));
  expect([c['54'], c['59']]).toEqual([valor.toFixed(2), nome.normalize('NFD').replace(/[^A-Za-z ]/g, '').toUpperCase()]);
});
// o QR do cartão, lido como a câmera leria: é o mesmo código do copiar pix, com a chave no campo 26
Then('o QR do cartão é um pix de R$ {num} pro/pra {word} na chave {string}', async ({ mundo }, valor, nome, chave) => {
  await expect.poll(async () => {
    const svg = await mundo.p.locator('#quitaQr svg').evaluate(s => s.outerHTML.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" '));
    const c = campos(await leQr(mundo.p, 'data:image/svg+xml,' + encodeURIComponent(svg)) || '');
    return [c['54'], c['59'], campos(c['26'] || '')['01']];
  }).toEqual([valor.toFixed(2), nome.toUpperCase(), chave]);
});
// as chaves se buscam de novo a cada 30s: o relógio anda até lá
When('o/a {word} troca a chave pix pra {string}', async ({ mundo }, quem, chave) => {
  mundo.banco.pix(mundo.sala, mundo.pessoa(quem).id, chave);
  await mundo.p.context().clock.runFor(30000);
});
// o dedo no lugar do mouse: a página pergunta pro aparelho com o que se aponta
Given('que eu tô no celular', async ({ mundo }) => {
  mundo.aparelho.push(() => {
    const pergunta = window.matchMedia.bind(window);
    window.matchMedia = q => pergunta(q.replace('(pointer: fine)', 'not all').replace('(pointer: coarse)', 'all'));
  });
});
Then('o cartão tem copiar pix, mas não tem QR', async ({ mundo }) => {
  await expect(mundo.p.locator('#overlayBox #quitaPix')).toBeVisible(); await expect(mundo.p.locator('#quitaQr')).toHaveCount(0);
});

// enviar pergunta antes pra quem é o link: "qualquer um" é o data-link-pra vazio
const envia = async (mundo, id) => {
  await mundo.p.click('#waBtn');
  const [baixou] = await Promise.all([mundo.p.waitForEvent('download'), mundo.p.click(`[data-link-pra="${id}"]`)]); mundo.nota.download = baixou;
};
When('eu toco em enviar', async ({ mundo }) => { await envia(mundo, ''); });
When('eu toco em enviar pra {word}', async ({ mundo }, quem) => { await envia(mundo, mundo.pessoa(quem).id); });
Then('baixa a imagem {string}', async ({ mundo }, nome) => {
  const d = mundo.nota.download; expect(d.suggestedFilename()).toBe(nome);
  // o arquivo do próprio download, que some quando a aba fecha: um receipt.png fixo no /tmp era disputado entre os workers
  const arq = await d.path(); mundo.nota.comanda = arq;
  expect(fs.readFileSync(arq).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
});

Then('a minha linha diz que eu devo {string}, só com o botão {string}', async ({ mundo }, valor, botao) => {
  const linha = mundo.p.locator('#mineRows .row.sub').first();
  await expect(linha.locator('.v')).toHaveText(valor);
  await expect(linha.locator('button')).toHaveText([botao]);
});
Then('os botões da minha linha são {string} e {string}', async ({ mundo }, um, outro) => {
  await mundo.p.waitForSelector('#mineRows [data-pix]', { timeout: 8000 });
  expect(await mundo.p.$$eval('#mineRows .dupla > button', l => l.map(b => b.textContent.trim()))).toEqual(expect.arrayContaining([um, outro]));
});

// o outro aparelho grava o pagamento no banco; a volta pra aba faz o sync na hora, sem esperar o poll.
// Pronto quando a gaveta anota o id: o aviso (ou a falta dele) já foi decidido
const pagaNoBanco = async (mundo, pagos, extra = {}) => {
  const sala = mundo.banco.arvore.rooms[mundo.sala], ids = [];
  for (const [quem, pra, valor] of pagos) {
    const id = 'pg' + ids.length + Date.now().toString(36);
    ids.push(id);
    sala.expenses = [...(sala.expenses || []), { id, kind: 'payment', desc: 'Pagamento', amount: valor,
      payer: mundo.pessoa(quem).id, among: [mundo.pessoa(pra).id], at: Date.now(), by: quem, ...extra }];
  }
  await mundo.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => mundo.p.evaluate(([k, ids]) => { const v = JSON.parse(localStorage.getItem(k) || '{}').paysSeen || [];
    return ids.every(i => v.includes(i)); }, [`tolisa:${mundo.sala}`, ids])).toBe(true);
};
// a minha nota fica velha: o pagamento entra no banco com o cartão do recebi já aberto, e ninguém avisa esta aba.
// Gravar antes do clique deixava o poll (a cada 6 s, em tempo real) trazer o pagamento primeiro: a linha sumia e o clique esperava à toa
When('o/a {word} paga R$ {num} pro/pra {word} em outro aparelho, antes da minha nota atualizar', async ({ mundo }, quem, valor, pra) => {
  mundo.comCartaoAberto = () => {
    const sala = mundo.banco.arvore.rooms[mundo.sala];
    sala.expenses = [...(sala.expenses || []), { id: 'pgfora', kind: 'payment', desc: 'Pagamento', amount: valor,
      payer: mundo.pessoa(quem).id, among: [mundo.pessoa(pra).id], at: Date.now(), by: quem }];
  };
});
// o poll sai pro banco e a resposta fica presa na rede: ela traz a sala de antes do que vier depois
When('a rede fica lenta no meio de uma sincronização', async ({ mundo }) => {
  mundo.banco.prendeLeitura();
  await mundo.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => mundo.banco.lidasPresas).toBeGreaterThan(0);
});
// o outro aparelho grava direto no banco, sem avisar esta aba (que está com a leitura presa)
When('o/a {word} marca em outro aparelho que recebeu R$ {num} da/do {word}', async ({ mundo }, quem, valor, de) => {
  const sala = mundo.banco.arvore.rooms[mundo.sala];
  sala.expenses = [...(sala.expenses || []), { id: 'rcfora', kind: 'payment', desc: 'Pagamento', amount: valor,
    payer: mundo.pessoa(de).id, among: [mundo.pessoa(quem).id], at: Date.now(), by: quem, byId: mundo.pessoa(quem).id }];
});
// o recebi do outro aparelho entra no banco entre a minha leitura e a minha gravação: a conferência de antes não vê ele
When('o/a {word} marca que recebeu R$ {num} da/do {word} bem na hora que o meu quitei sobe', async ({ mundo }, quem, valor, de) => {
  const deve = mundo.pessoa(de).id, recebe = mundo.pessoa(quem).id;
  mundo.banco.noMeio = (sala, novo) => {
    if (!(novo?.expenses || []).some(e => e.kind === 'payment' && e.payer === deve)) return false;
    const atual = mundo.banco.arvore.rooms[sala];
    atual.expenses = [...(atual.expenses || []), { id: 'rcjunto', kind: 'payment', desc: 'Pagamento', amount: valor,
      payer: deve, among: [recebe], at: Date.now(), by: quem, byId: recebe }];
    return true;
  };
});
When('eu toco em quitei na primeira linha de Minha conta', async ({ mundo }) => { await mundo.p.click('#mineRows [data-settle]'); await mundo.p.click('#okBtn'); });
When('o/a {word} paga R$ {num} pro/pra {word} em outro aparelho', async ({ mundo }, quem, valor, pra) => { await pagaNoBanco(mundo, [[quem, pra, valor]]); });
When('a Mengla e o Klinsmann pagam o que devem pro Fernando em outro aparelho', async ({ mundo }) => {
  await pagaNoBanco(mundo, [['Mengla', 'Fernando', 174.43], ['Klinsmann', 'Fernando', 73.61]]);
});
// a hora já vem com a nota aberta: aí um sync inteiro, que reescreve o #status no fim, depois do aviso
When('o app sincroniza', async ({ mundo }) => {
  await expect(mundo.p.locator('#status')).toHaveText(/Sincronizado \d/);
  await sincroniza(mundo.p);
});
Then('não aparece aviso de pagamento', async ({ mundo }) => { await expect(mundo.p.locator('#toast')).not.toContainText('te pag'); });

// quem recebe age na própria linha de Minha conta: o recebi, e no cartão dele o perdoar (dívida pequena e de ontem)
const linhaDe = (p, nome) => p.locator('#mineRows .row.sub').filter({ has: p.locator('.nm', { hasText: nome }) });
const perdoa = async (mundo, nome) => {
  const p = mundo.p;
  await p.evaluate(() => { window.__aberto = null; });
  await linhaDe(p, nome).locator('[data-recebi]').click();
  if (mundo.comCartaoAberto) { await p.waitForSelector('#perdoaBtn'); mundo.comCartaoAberto(); mundo.comCartaoAberto = null; }
  await p.click('#perdoaBtn');
};
When('eu marco que recebi da/do {word}', async ({ mundo }, nome) => {
  await linhaDe(mundo.p, nome).locator('[data-recebi]').click(); await mundo.p.click('#okBtn');
  await expect(mundo.p.locator('#toast')).toContainText(/Recebido|quitado/);
});
When('eu marco que recebi só R$ {num} da/do {word}', async ({ mundo }, valor, nome) => {
  await linhaDe(mundo.p, nome).locator('[data-recebi]').click(); await mundo.p.fill('#quitaValor', valor.toFixed(2)); await mundo.p.click('#okBtn');
  await expect(mundo.p.locator('#toast')).toContainText('Recebido');
});
// abre o cartão do recebi de cada linha e vê se ele oferece o perdoar
const perdoaveis = async (p) => {
  const quem = [];
  for (const linha of await p.locator('#mineRows .row.sub:has([data-recebi])').all()) {
    await linha.locator('[data-recebi]').click(); await p.waitForSelector('#okBtn');
    if (await p.locator('#perdoaBtn').count()) quem.push(await linha.locator('.nm').textContent());
    await p.click('#cancelBtn');
  }
  return quem;
};
// o cartão do "Perdoado!" fecha sem avisar; se a nota já estava quitada, ele nem abre
When('eu perdoo a/o {word}', async ({ mundo }, nome) => {
  await perdoa(mundo, nome);
  await mundo.p.waitForFunction(() => document.querySelector('#quitOk') || /quitado/i.test(document.querySelector('#toast')?.textContent || ''));
  if (await mundo.p.locator('#quitOk').count()) await mundo.p.click('#quitOk');
});
When('eu perdoo a/o {word} e aviso no zap', async ({ mundo }, nome) => { await perdoa(mundo, nome); await mundo.p.click('#waAviso'); });
Then('o zap abre com o perdão dos R$ {num} da/do {word}', async ({ mundo }, valor, nome) => {
  await expect.poll(() => mundo.p.evaluate(() => window.__aberto)).not.toBeNull();
  const msg = await mundo.p.evaluate(() => decodeURIComponent(window.__aberto.split('text=')[1]).replace(/\u00a0/g, ' '));
  const [frase, link] = msg.split('\n');
  expect(frase).toMatch(new RegExp(`^\\S+ ${nome}, .*R\\$ ${valor.toFixed(2).replace('.', ',')}`));
  expect(frase).toContain('*bailedamada*');
  expect(link).toBe(`${mundo.base}/pago/?evento=bailedamada&quem=${mundo.pessoa(nome).id}`);
});
Then('só a/o {word} pode ser perdoado em Minha conta', async ({ mundo }, nome) => { expect(await perdoaveis(mundo.p)).toEqual([nome]); });
When('eu começo a desfazer o perdão {string}', async ({ mundo }, txt) => {
  await tocaTresVezes(mundo.p, pago(mundo.p, txt).locator('[data-undo]', { hasText: 'PERDOADO' }));
});
Then('o cartão pergunta {string}', async ({ mundo }, txt) => { await expect(mundo.p.locator('#overlayBox h2')).toHaveText(txt); });
// a festa inteira anda no tempo junto: o último gasto fica com a idade pedida
// (os pagamentos ficam onde estão: a idade da dívida conta do último gasto)
const anotadoHa = (mundo, dias) => {
  const gastos = mundo.evento.expenses.filter(e => e.kind !== 'payment');
  const desloca = AGORA - dias * 86400000 - Math.max(...gastos.map(e => e.at));
  for (const e of gastos) e.at += desloca;
};
Given('que o último gasto foi anotado há {int} dias', async ({ mundo }, dias) => { anotadoHa(mundo, dias); });
Given('que o/a {word} já pagou R$ {num} pro/pra {word}', async ({ mundo }, quem, valor, pra) => {
  mundo.evento.expenses.push({ id: 'pg' + mundo.evento.expenses.length, kind: 'payment', desc: 'Pagamento', amount: valor,
    payer: mundo.pessoa(quem).id, among: [mundo.pessoa(pra).id], at: AGORA - 86400000, by: quem });
});
When('o/a {word} perdoa os R$ {num} da/do {word} em outro aparelho', async ({ mundo }, quem, valor, devedor) => {
  await pagaNoBanco(mundo, [[devedor, quem, valor]], { forgiven: true, by: quem });
});
