const { Given, When, Then, expect, AGORA } = require('./_mundo.cjs');

// o banco pode ter vários eventos; o mundo passa a falar do que foi nomeado
const usa = (mundo, nome) => { const rooms = mundo.banco.arvore.rooms;
  mundo.sala = Object.keys(rooms).find(id => rooms[id].name === nome); mundo.evento = rooms[mundo.sala]; };
const recarrega = async (mundo, acao) => { await Promise.all([mundo.p.waitForEvent('load'), acao()]); await mundo.p.waitForSelector('#overlayBox h2, #overlayBox h1, #app:not(.loading)'); };
const ev = (mundo, nome) => mundo.p.locator('#overlayBox .ev', { hasText: nome });

When('eu abro o evento {string} como {word}', async ({ mundo }, nome, quem) => { usa(mundo, nome); await mundo.abre({ quem }); });
When('eu abro o evento {string}', async ({ mundo }, nome) => { usa(mundo, nome); await mundo.abre(); await mundo.p.waitForSelector('#app:not(.loading)'); });
When('eu entro no evento {string}', async ({ mundo }, nome) => {
  usa(mundo, nome); await recarrega(mundo, () => mundo.p.evaluate(q => { location.search = q; }, '?evento=' + nome));
  await mundo.p.waitForSelector('#app:not(.loading)');
});
When('eu entro no evento {string} como {word}', async ({ mundo }, nome, quem) => {
  usa(mundo, nome); await recarrega(mundo, () => mundo.p.evaluate(q => { location.search = q; }, '?evento=' + nome));
  await mundo.p.waitForSelector('#app:not(.loading)'); await mundo.souEu(quem);
});
When('eu abro o site sem código', async ({ mundo }) => { await recarrega(mundo, () => mundo.p.goto(mundo.base + '/')); await mundo.p.waitForSelector('#gateCode'); });
When('eu digito o código {string} no cartão do evento', async ({ mundo }, codigo) => {
  usa(mundo, codigo); await mundo.p.fill('#gateCode', codigo);
  await recarrega(mundo, () => mundo.p.click('#gateForm button')); await mundo.p.waitForSelector('#app:not(.loading)');
});
// o "praia" do Contexto é de antes do código sorteado: digitado, ele perguntaria se é de outra turma
When('eu colo o link do {string} no campo do código', async ({ mundo }, nome) => {
  usa(mundo, nome); await mundo.p.fill('#gateCode', `${mundo.base}/?evento=${nome}`); await mundo.p.click('#gateForm button');
  await mundo.p.waitForSelector('#app:not(.loading)');
});
When('eu colo o link do {string} no cartão do evento', async ({ mundo }, nome) => {
  usa(mundo, nome); await mundo.p.fill('#gateCode', `${mundo.base}/?evento=${nome}`);
  await recarrega(mundo, () => mundo.p.click('#gateForm button')); await mundo.p.waitForSelector('#app:not(.loading)');
});
When('eu toco no {string} da lista', async ({ mundo }, nome) => {
  usa(mundo, nome); await recarrega(mundo, () => ev(mundo, nome).click()); await mundo.p.waitForSelector('#app:not(.loading)');
});
Then('o saldo do {string} é {word}', async ({ mundo }, nome, cor) => {
  await expect(ev(mundo, nome).locator('.v')).toHaveCSS('color', { verde: 'rgb(21, 112, 58)', vermelho: 'rgb(155, 28, 28)' }[cor]);
});
Then('o código do evento não pega o foco sozinho', async ({ mundo }) => { await expect(mundo.p.locator('#gateCode')).not.toBeFocused(); });
When('eu toco no ✕ do {string}', async ({ mundo }, nome) => { await mundo.p.getByRole('button', { name: `esquecer o evento ${nome}`, exact: true }).click(); await mundo.p.waitForSelector('#okBtn'); });
Then('o site pergunta {string} com o botão vermelho', async ({ mundo }, txt) => {
  await expect(mundo.p.locator('#overlayBox h2')).toHaveText(txt);
  await mundo.p.mouse.move(0, 0);   // o botão nasce debaixo do mouse que tocou o ✕, e o hover escurece ele
  await expect(mundo.p.locator('#okBtn')).toHaveCSS('background-color', 'rgb(155, 28, 28)');
});
When('eu confirmo', async ({ mundo }) => { await mundo.p.click('#okBtn'); });
When('eu confirmo, e a página recarrega', async ({ mundo }) => { await recarrega(mundo, () => mundo.p.click('#okBtn')); await mundo.p.waitForSelector('#gateCode'); });
Then('a lista do cartão tem só {string}', async ({ mundo }, nome) => {
  await expect(mundo.p.locator('#overlayBox .ev .l')).toHaveText([nome]);
});
Then('a lista de eventos está vazia', async ({ mundo }) => { await expect(mundo.p.locator('#overlayBox .ev')).toHaveCount(0); });

// a data da lista é a última mudança no evento (updatedAt), não a última vez que alguém abriu
Given('que o {string} mudou pela última vez há {int} dias', async ({ mundo }, nome, dias) => {
  Object.values(mundo.banco.arvore.rooms).find(r => r.name === nome).updatedAt = AGORA - dias * 86400000;
});
Then('a lista de eventos é:', async ({ mundo }, tabela) => {
  // a data do banco chega depois do cartão abrir: espera a lista redesenhar
  await expect.poll(() => mundo.p.$$eval('#overlayBox .ev', evs => evs.map(e => [e.querySelector('.l').textContent.trim(), e.querySelector('.sub span:last-child').textContent.trim()])))
    .toEqual(tabela.raw());
});
Given('alguém mexe no {string} ontem, em outro aparelho', async ({ mundo }, nome) => {
  Object.values(mundo.banco.arvore.rooms).find(r => r.name === nome).updatedAt = AGORA - 86400000;
});

// soma e selo da lista: chegam depois do cartão abrir quando o banco trouxe novidade
const cores = { verde: 'rgb(21, 112, 58)', vermelho: 'rgb(155, 28, 28)', cinza: 'rgb(90, 74, 48)' };
// o extrato embaixo da lista: cada linha com o nome, o valor e a cor do valor
Then('o extrato embaixo da lista é:', async ({ mundo }, tabela) => {
  const nomeDa = Object.fromEntries(Object.entries(cores).map(([n, c]) => [c, n]));
  await expect.poll(() => mundo.p.$$eval('#overlayBox .evtotal .row', rs => rs.map(r => {
    const v = r.querySelector('.v');
    return [r.querySelector('.l').textContent.trim(), v.textContent.replace(/\u00a0/g, ' ').trim(), getComputedStyle(v).color];
  })).then(rs => rs.map(([l, v, c]) => [l, v, nomeDa[c] || c]))).toEqual(tabela.raw());
});
Then('o subtítulo da lista diz {string}', async ({ mundo }, txt) => { await expect(mundo.p.locator('#taglineGate')).toHaveText(txt); });
// pagamento e perdão já feitos num evento pelo nome, antes de abrir
const pagamentoNo = (mundo, nome, quem, pra, valor, extra = {}) => {
  const sala = Object.values(mundo.banco.arvore.rooms).find(r => r.name === nome), id = n => sala.people.find(p => p.name === n).id;
  sala.expenses = [...(sala.expenses || []), { id: 'pg' + (sala.expenses || []).length, kind: 'payment', desc: 'Pagamento', amount: valor,
    payer: id(quem), among: [id(pra)], at: AGORA - 86400000, by: quem, ...extra }];
};
Given('que a/o {word} já pagou R$ {num} pra/pro {word} no {string}', async ({ mundo }, quem, valor, pra, nome) => { pagamentoNo(mundo, nome, quem, pra, valor); });
Given('que a/o {word} já perdoou os R$ {num} da/do {word} no {string}', async ({ mundo }, quem, valor, devedor, nome) => {
  pagamentoNo(mundo, nome, devedor, quem, valor, { forgiven: true, by: quem });
});
Then('o saldo do {string} na lista é {string}', async ({ mundo }, nome, txt) => { await expect(ev(mundo, nome).locator('.v')).toHaveText(txt); });
// os quites antigos ficam num recolhido no fim da lista, fechado
Then('a lista à vista tem só {string}', async ({ mundo }, nome) => {
  await expect.poll(() => mundo.p.$$eval('#overlayBox .evs > .ev .l', l => l.map(n => n.textContent.trim()))).toEqual([nome]);
});
Then('a lista à vista tem {string} e {string}', async ({ mundo }, a, b) => {
  await expect.poll(() => mundo.p.$$eval('#overlayBox .evs > .ev .l', l => l.map(n => n.textContent.trim()))).toEqual([a, b]);
});
Then('embaixo diz {string}, com o {string} dentro', async ({ mundo }, txt, nome) => {
  const a = mundo.p.locator('#overlayBox details.antigos');
  await expect(a.locator('summary')).toHaveText(txt); await expect(a).not.toHaveAttribute('open', '');
  await expect(a.locator('.ev .l')).toHaveText(nome);
});
// o banco ganha o pagamento e o updatedAt anda: é assim que a lista sabe que o evento mudou
When('a/o {word} paga R$ {num} pra/pro {word} no {string}, em outro aparelho', async ({ mundo }, quem, valor, pra, nome) => {
  const sala = Object.values(mundo.banco.arvore.rooms).find(r => r.name === nome), id = n => sala.people.find(p => p.name === n).id;
  sala.expenses = [...(sala.expenses || []), { id: 'pgfora', kind: 'payment', desc: 'Pagamento', amount: valor, payer: id(quem), among: [id(pra)], at: AGORA + 60000, by: quem }];
  sala.updatedAt = AGORA + 60000;
});
Then('a mensagem do zap começa com {string}', async ({ mundo }, txt) => {
  await expect.poll(() => mundo.p.evaluate(() => window.__aberto ? decodeURIComponent(window.__aberto.split('text=')[1]).replace(/\u00a0/g, ' ').split('\n')[0] : null)).toBe(txt);
});

// a bolinha no ícone do app instalado
Given('que meu celular mostra bolinha no ícone do app', async ({ mundo }) => { mundo.celularComBolinha = true; });
Then('a bolinha no ícone diz {int}', async ({ mundo }, n) => { await expect.poll(() => mundo.p.evaluate(() => window.__bolinha)).toBe(n); });
Then('a bolinha some do ícone', async ({ mundo }) => { await expect.poll(() => mundo.p.evaluate(() => window.__bolinha)).toBe(0); });
