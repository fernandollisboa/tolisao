const { Given, When, Then, expect, idDe, AGORA, sincroniza } = require('./_mundo.cjs');

const dinheiro = v => v.toFixed(2).replace('.', ',');
// a marca de novo/mudou vem colada na frente do nome do item
const item = (p, nome) => p.locator('#expenses .item[data-item]').filter({ has: p.locator('.row .l', { hasText: new RegExp(`^(?:novo|mudou)?\\s*${nome.replace(/[()]/g, '\\$&')}$`) }) });

Then('a lista tem {int} itens', async ({ mundo }, n) => { await expect(mundo.p.locator('#expenses .item[data-item]')).toHaveCount(n); });
Then('o primeiro item da lista é {string} de {word}', async ({ mundo }, nome, valor) => {
  const r = mundo.p.locator('#expenses .item').first().locator('.row');
  await expect(r.locator('.l')).toHaveText(nome); await expect(r.locator('.v')).toHaveText(valor);
});
Then('o ✎ está/continua chamando', async ({ mundo }) => { await expect(mundo.p.locator('#fab')).toHaveClass(/\bchamando\b/); });

When('eu abro a lista de itens', async ({ mundo }) => { await mundo.p.click('#itemsHead'); await expect(mundo.p.locator('#expenses .item').first()).toBeVisible(); });
// o ponteiro fica onde tocou, como o dedo no celular: o item tem que fechar mesmo com ele em cima
When('eu toco no nome do {string}', async ({ mundo }, nome) => { await item(mundo.p, nome).locator('.row .l').click(); });
Then('o {string} mostra quem divide: {string}', async ({ mundo }, nome, txt) => {
  const it = item(mundo.p, nome); await expect(it).toHaveClass(/\bopen\b/);
  await expect(it.locator('.who')).toBeVisible(); await expect(it.locator('.small')).toContainText(txt);
});

When('eu toco no ✎', async ({ mundo }) => { await mundo.p.click('#fab'); await mundo.p.waitForSelector('#sheet:not(.hidden)'); });
Then('o anotar fecha', async ({ mundo }) => { await expect(mundo.p.locator('#sheet')).toHaveClass(/\bhidden\b/); });
Then('o ✎ fica com o foco', async ({ mundo }) => { await expect(mundo.p.locator('#fab')).toBeFocused(); });
When('eu anoto {string} de R$ {num} dividido igualmente', async ({ mundo }, desc, valor) => {
  const p = mundo.p; await p.click('#fab'); await p.waitForSelector('#sheet:not(.hidden)');
  await p.fill('#amount', dinheiro(valor)); await p.fill('#desc', desc); await p.click('#expenseForm button.big');
  await p.waitForSelector('#sheet', { state: 'hidden' });
});
When('eu preencho R$ {num} de {string}', async ({ mundo }, valor, desc) => { await mundo.p.fill('#amount', dinheiro(valor)); await mundo.p.fill('#desc', desc); });
// deixa marcados nos chips só os nomes da lista
const marcaSo = async (mundo, gente) => {
  const quero = new Set(gente.map(n => mundo.pessoa(n).id));
  for (const chip of await mundo.p.locator('#splitChips input').all()) if ((await chip.isChecked()) !== quero.has(await chip.inputValue())) await chip.locator('xpath=..').click();
};
When('eu divido só entre {gente}, em partes diferentes', async ({ mundo }, gente) => {
  await marcaSo(mundo, gente);
  await mundo.p.click('#splitSeg [data-modo="custom"]'); await mundo.p.waitForSelector('#sharesBox:not(.hidden)');
});
const poe = (mundo, v, n) => mundo.p.fill(`#sharesBox input[data-share="${mundo.pessoa(n).id}"]`, dinheiro(v));
When('eu ponho R$ {num} pra {word} e R$ {num} pra {word}', async ({ mundo }, v1, n1, v2, n2) => { await poe(mundo, v1, n1); await poe(mundo, v2, n2); });
// abre o anotar, dá o valor e o quê e vai pra aba das partes diferentes; só entre `gente`, se vier
const comecaPartes = async (mundo, desc, valor, gente) => {
  const p = mundo.p; await p.click('#fab'); await p.waitForSelector('#sheet:not(.hidden)');
  await p.fill('#amount', dinheiro(valor)); await p.fill('#desc', desc);
  if (gente) await marcaSo(mundo, gente);
  await p.click('#splitSeg [data-modo="custom"]'); await p.waitForSelector('#sharesBox:not(.hidden)');
};
const comecaDuas = async (mundo, desc, valor, v1, n1, v2, n2) => { await comecaPartes(mundo, desc, valor, [n1, n2]); await poe(mundo, v1, n1); await poe(mundo, v2, n2); };
When('eu começo a anotar {string} de R$ {num} com R$ {num} pra {word} e R$ {num} pra {word}', async ({ mundo }, ...a) => { await comecaDuas(mundo, ...a); });
When('eu anoto {string} de R$ {num} com R$ {num} pra {word} e R$ {num} pra {word}', async ({ mundo }, ...a) => {
  await comecaDuas(mundo, ...a); await mundo.p.click('#expenseForm button.big'); await mundo.p.waitForSelector('#sheet', { state: 'hidden' });
});
When('eu começo a anotar {string} de R$ {num} em partes diferentes, com R$ {num} pro/pra {word}', async ({ mundo }, desc, valor, v, n) => {
  await comecaPartes(mundo, desc, valor); await poe(mundo, v, n);
});
Then('o formulário diz que faltam R$ {num}', async ({ mundo }, v) => { await expect(mundo.p.locator('#falta')).toHaveText(new RegExp(`faltam R\\$\\s${dinheiro(v)}`)); });
Then('o formulário diz que fechou', async ({ mundo }) => { await expect(mundo.p.locator('#falta')).toHaveText(/fechou/); });
Then('ainda não dá pra anotar', async ({ mundo }) => { await expect(mundo.p.locator('#expenseForm button.big')).toBeDisabled(); });
Then('já dá pra anotar', async ({ mundo }) => { await expect(mundo.p.locator('#expenseForm button.big')).toBeEnabled(); });

When('eu digito {string} no valor', async ({ mundo }, txt) => { await mundo.p.type('#amount', txt); });

Then('a frase de como está dividido diz {string}', async ({ mundo }, txt) => {
  await expect.poll(() => mundo.p.$eval('#splitHint', h => h.innerText.replace(/\u00a0/g, ' ').trim())).toBe(txt);
});
When('eu divido só com {gente}', async ({ mundo }, gente) => {
  await marcaSo(mundo, gente);
});
When('eu toco em "desmarcar todos"', async ({ mundo }) => { await mundo.p.getByRole('button', { name: 'desmarcar todos' }).click(); });
When('eu anoto {string} e depois {string}, os dois de R$ {num} divididos igualmente', async ({ mundo }, a, b, valor) => {
  for (const desc of [a, b]) {
    const p = mundo.p; await p.click('#fab'); await p.waitForSelector('#sheet:not(.hidden)');
    await p.fill('#amount', dinheiro(valor)); await p.fill('#desc', desc); await p.click('#expenseForm button.big');
    // o segundo, de mesmo valor e mesmo pagador, cai no "já anotaram?": anota mesmo assim
    if (desc === b) await p.click('#okBtn');
    await p.waitForSelector('#sheet', { state: 'hidden' });
  }
});
Then('a aba igual fica marcada', async ({ mundo }) => {
  const aba = mundo.p.locator('#splitSeg [data-modo="equal"]'); await expect(aba).toHaveClass(/\bon\b/); await expect(aba).toHaveAttribute('aria-selected', 'true');
});
When('eu começo a digitar a parte do {word}', async ({ mundo }, n) => { await mundo.p.focus(`#sharesBox input[data-share="${mundo.pessoa(n).id}"]`); });
When('a nota sincroniza', async ({ mundo }) => { await sincroniza(mundo.p); });
Then('o cursor continua na parte do {word}', async ({ mundo }, n) => {
  await expect(mundo.p.locator(`#sharesBox input[data-share="${mundo.pessoa(n).id}"]`)).toBeFocused();
});
// o "+ pessoa" do fim dos chips de quem divide vira uma casinha de nome
const comecaAPor = async (p, nome) => { await p.click('#splitChips [data-mais-pessoa]'); await p.locator('#novaPessoa').pressSequentially(nome); };
When('eu começo a pôr a/o {word} no gasto', async ({ mundo }, nome) => { await comecaAPor(mundo.p, nome); });
When('eu ponho a/o {word} no gasto', async ({ mundo }, nome) => {
  await comecaAPor(mundo.p, nome); await mundo.p.press('#novaPessoa', 'Enter');
  await expect(mundo.p.locator('#splitChips .chip.on', { hasText: nome })).toBeVisible();
});
Then('o cursor continua no nome da/do {word}', async ({ mundo }, nome) => {
  await expect(mundo.p.locator('#novaPessoa')).toBeFocused(); await expect(mundo.p.locator('#novaPessoa')).toHaveValue(nome);
});
Then('todo mundo divide, com as partes vazias', async ({ mundo }) => {
  const campos = mundo.p.locator('#sharesBox input[data-share]');
  await expect(campos).toHaveCount(await mundo.p.locator('#splitChips input').count());
  for (const c of await campos.all()) await expect(c).toHaveValue('');
});
When('eu toco na aba das partes diferentes', async ({ mundo }) => { await mundo.p.click('#splitSeg [data-modo="custom"]'); });
When('eu toco em "dividir o resto igual"', async ({ mundo }) => { await mundo.p.click('#restoIgual'); });
Then('as partes ficam:', async ({ mundo }, tabela) => {
  for (const { pessoa, parte } of tabela.hashes()) await expect(mundo.p.locator(`#sharesBox input[data-share="${mundo.pessoa(pessoa).id}"]`)).toHaveValue(parte);
});
When('eu tiro o/a {word} da divisão', async ({ mundo }, n) => {
  await mundo.p.locator('#sharesBox .lin').filter({ has: mundo.p.locator(`input[data-share="${mundo.pessoa(n).id}"]`) }).locator('.ck').click();
});
When('eu apago a parte do/da {word} e toco em "o resto" nela', async ({ mundo }, n) => {
  const id = mundo.pessoa(n).id; await mundo.p.fill(`#sharesBox input[data-share="${id}"]`, ''); await mundo.p.click(`#sharesBox [data-resto="${id}"]:not(.hidden)`);
});
Then('a parte do/da {word} fica {string}', async ({ mundo }, n, v) => { await expect(mundo.p.locator(`#sharesBox input[data-share="${mundo.pessoa(n).id}"]`)).toHaveValue(v); });

Then('a linha dos itens diz {string}', async ({ mundo }, txt) => { await expect(mundo.p.locator('#itemsCount')).toHaveText(txt); });
Then('os itens aparecem', async ({ mundo }) => { await expect(mundo.p.locator('#expenses .item').first()).toBeVisible(); });
Then('os itens somem', async ({ mundo }) => { await expect(mundo.p.locator('#expenses .item').first()).toBeHidden(); });
When('eu toco na linha dos itens', async ({ mundo }) => { await mundo.p.click('#itemsHead'); });
When('eu salvo', async ({ mundo }) => { await mundo.p.click('#expenseForm button.big'); });
Then('embaixo dele está escrito {string}', async ({ mundo }, txt) => {
  await mundo.p.mouse.move(0, 0);
  await expect.poll(() => mundo.p.locator('#expenses .item').first().locator('.small > span').evaluate(e => e.innerText.replace(/\u00a0/g, ' ').trim())).toBe(txt);
});
Then('a lista fica separada em {int} dias', async ({ mundo }, n) => { await expect(mundo.p.locator('#expenses .day')).toHaveCount(n); });

When('eu apago o {string}', async ({ mundo }, nome) => { await item(mundo.p, nome).getByRole('button', { name: `excluir o gasto ${nome}` }).click(); await mundo.p.click('#okBtn'); });
Then('o {string} aparece riscado, apagado por {word}', async ({ mundo }, nome, quem) => {
  const r = mundo.p.locator('#gone .item.apagado').filter({ hasText: nome });
  await expect(r.locator('.row .l')).toHaveCSS('text-decoration-line', 'line-through');
  await expect(r.locator('.small')).toContainText(`apagado por ${quem}`);
});
Then('o fim da lista diz {string}', async ({ mundo }, txt) => { await expect(mundo.p.locator('#goneToggle')).toHaveText(txt); });
Then('a minha parte no {string} é {word}', async ({ mundo }, nome, valor) => { await expect(item(mundo.p, nome).locator('.small')).toContainText(`minha parte ${valor}`); });
Then('o fim da lista fecha a minha conta:', async ({ mundo }, tabela) => {
  const limpo = t => t.replace(/\s+/g, ' ').trim();
  await expect.poll(() => mundo.p.locator('#deOnde .row').evaluateAll(ls => ls.map(l => [l.querySelector('.l').textContent, l.querySelector('.v').textContent])))
    .toEqual(tabela.hashes().map(l => [l['o quê'], limpo(l.valor).replace('R$ ', 'R$')]));
});
When('eu abro os itens apagados', async ({ mundo }) => { await mundo.p.click('#goneToggle'); });
Then('nenhum item aparece riscado', async ({ mundo }) => { await expect(mundo.p.locator('.item.apagado')).toHaveCount(0); });
Then('o total dos itens fica {word}', async ({ mundo }, v) => { await expect(mundo.p.locator('#total')).toContainText(v); });
When('eu edito o {string}', async ({ mundo }, nome) => {
  const it = item(mundo.p, nome); await it.locator('.row .l').click(); await it.locator('[data-edit-expense]').click();
  await mundo.p.waitForSelector('#sheet:not(.hidden)');
});
When('eu mudo a descrição pra {string} e salvo', async ({ mundo }, desc) => {
  mundo.descEditada = desc;
  await mundo.p.fill('#desc', desc); await mundo.p.click('#expenseForm button.big'); await mundo.p.waitForSelector('#sheet', { state: 'hidden' });
});
Then('o formulário vem com R$ {num} de {string}', async ({ mundo }, v, desc) => {
  await expect(mundo.p.locator('#amount')).toHaveValue(dinheiro(v)); await expect(mundo.p.locator('#desc')).toHaveValue(desc);
  await expect(mundo.p.locator('#sheet h2')).toHaveText('Editar');
});
When('eu troco o valor pra R$ {num} e salvo', async ({ mundo }, v) => {
  await mundo.p.fill('#amount', dinheiro(v)); await mundo.p.click('#expenseForm button.big'); await mundo.p.waitForSelector('#sheet', { state: 'hidden' });
});
Then('o {string} fica de {word}', async ({ mundo }, nome, v) => { await expect(item(mundo.p, nome).locator('.row .v')).toHaveText(v); });
When('eu fecho o anotar', async ({ mundo }) => { await mundo.p.click('#sheetClose'); await mundo.p.waitForSelector('#sheet', { state: 'hidden' }); });
Then('o formulário vem vazio, pra anotar', async ({ mundo }) => {
  await expect(mundo.p.locator('#amount')).toHaveValue(''); await expect(mundo.p.locator('#desc')).toHaveValue('');
  await expect(mundo.p.locator('#sheet h2')).toHaveText('Anotar'); await expect(mundo.p.locator('#expenseForm button.big')).toHaveText('Anotar');
});

Then('quem pagou é a/o {word}', async ({ mundo }, nome) => {
  await expect(mundo.p.locator('#payer option:checked')).toHaveText(`${nome} pagou`);
});

When('outro aparelho anota {string} de R$ {num} bem na hora que eu gravo o {string}', async ({ mundo }, desc, valor, meu) => {
  const lia = mundo.pessoa('Lia').id;
  mundo.banco.noMeio = (sala, novo) => {
    if (!(novo?.expenses || []).some(e => e.desc === meu)) return false;
    const atual = mundo.banco.arvore.rooms[sala];
    atual.expenses = [...(atual.expenses || []), { id: 'dooutro', desc, amount: valor, payer: lia, among: [lia], at: Date.now() }];
    return true;
  };
});
// rede lenta no bar: a gravação da sala só volta no "a rede melhora". A sala vai completa, como o app grava: sem o v e o
// updatedAt ele regrava ela já na abertura, e era essa gravação que ficava presa, não a do primeiro gasto
Given('que a rede tá lenta', async ({ mundo }) => { Object.assign(mundo.evento, { v: 2, updatedAt: AGORA - 86400000 }); mundo.banco.segura(); });
When('a rede melhora', async ({ mundo }) => { expect(mundo.banco.solta(), 'nada tava indo pro banco').toBeGreaterThan(0); });
// a aba escondida não faz o poll, que numa máquina lenta podia gravar o que o sync deixou pra trás antes do Então (#490)
When('eu guardo o celular no bolso', async ({ mundo }) => {
  await mundo.p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
});
// o outro aparelho abre a nota do zero: o que ele vê é o que ficou gravado
Then('a lista tem o {string} e o {string}', async ({ mundo }, a, b) => {
  for (const nome of [a, b]) await expect(item(mundo.p, nome)).toHaveCount(1);
});

// o outro aparelho grava direto no banco; este só fica sabendo no próximo sync, o de quando eu gravo
const salaNoBanco = mundo => mundo.banco.arvore.rooms[mundo.sala];
// a edição do outro aparelho é de um minuto antes da minha (o relógio da página começa em AGORA)
const trocaValor = async ({ mundo }, quem, desc, valor) => {
  const sala = salaNoBanco(mundo), velho = sala.expenses.find(e => e.desc === desc);
  sala.expenses = [...sala.expenses.filter(e => e !== velho), { ...velho, id: 'dooutro', amount: valor }];
  sala.deleted = [...(sala.deleted || []), velho.id];
  sala.gone = [...(sala.gone || []), { id: velho.id, desc, amount: velho.amount, at: velho.at, by: quem, goneAt: AGORA - 60000, to: 'dooutro' }];
};
Given('que a/o {word} trocou o valor do/da {string} pra R$ {num} em outro aparelho', trocaValor);
Then('o {string} está marcado como mudou', async ({ mundo }, nome) => { await expect(item(mundo.p, nome).locator('.row .tag')).toHaveText('mudou'); });
Then('o {string} não está marcado', async ({ mundo }, nome) => { await expect(item(mundo.p, nome).locator('.row .tag')).toHaveCount(0); });
Then('o {string} diz {string}', async ({ mundo }, nome, txt) => {
  await expect(item(mundo.p, nome).locator('.small .by')).toHaveText(`· ${txt}`);
});

// quem anotou: o aparelho grava o nome e o id de quem estava nele na hora
Given('que a/o {word} anotou o {string}', async ({ mundo }, quem, nome) => {
  const p = mundo.pessoa(quem), e = mundo.evento.expenses.find(x => x.desc === nome);
  Object.assign(e, { by: p.name, byId: p.id });
});
// o nome muda só na turma: o que já foi anotado continua com o nome velho escrito
Given('que a/o {word} trocou o nome pra {word}', async ({ mundo }, de, pra) => { mundo.pessoa(de).name = pra; });
Given('que entrou na turma outra/outro {word}', async ({ mundo }, nome) => {
  mundo.evento.people.push({ id: idDe(nome) + 'nova', name: nome, at: mundo.evento.people.length + 1 });
});
Then('o {string} diz que foi anotado por {word}', async ({ mundo }, nome, quem) => {
  await expect(item(mundo.p, nome).locator('.small .by')).toHaveText(`· anotado por ${quem}`);
});
Then('eu posso editar e excluir o {string}', async ({ mundo }, nome) => {
  await expect(item(mundo.p, nome).locator('[data-edit-expense]')).toHaveCount(1);
  await expect(item(mundo.p, nome).locator('[data-del-expense]')).toHaveCount(1);
});
Then('eu posso editar mas não excluir o {string}', async ({ mundo }, nome) => {
  await expect(item(mundo.p, nome).locator('[data-edit-expense]')).toHaveCount(1);
  await expect(item(mundo.p, nome).locator('[data-del-expense]')).toHaveCount(0);
});

// o outro aparelho grava direto no banco, uns minutos antes: a minha nota ainda não sabe dele
const anotaPorOutro = (mundo, quem, desc, valor, pagou, min) => {
  const sala = salaNoBanco(mundo), p = mundo.pessoa(quem);
  sala.expenses = [...(sala.expenses || []), { id: 'dooutro', desc, amount: valor, payer: mundo.pessoa(pagou).id,
    among: sala.people.map(x => x.id), at: AGORA - min * 60000, by: p.name, byId: p.id }];
};
When('a/o {word} anota em outro aparelho um {string} de R$ {num} que a/o {word} pagou, há {int} minutos', async ({ mundo }, quem, desc, valor, pagou, min) => {
  anotaPorOutro(mundo, quem, desc, valor, pagou, min);
});
Given('que a/o {word} anotou um {string} de R$ {num} que a/o {word} pagou', async ({ mundo }, quem, desc, valor, pagou) => {
  anotaPorOutro(mundo, quem, desc, valor, pagou, 1);
});
When('eu tento anotar {string} de R$ {num} que eu paguei', async ({ mundo }, desc, valor) => {
  const p = mundo.p; await p.click('#fab'); await p.waitForSelector('#sheet:not(.hidden)');
  await p.fill('#amount', dinheiro(valor)); await p.fill('#desc', desc); await p.click('#expenseForm button.big');
});
Then('o anotar continua aberto com R$ {num} de {string}', async ({ mundo }, v, desc) => {
  await expect(mundo.p.locator('#sheet')).toBeVisible();
  await expect(mundo.p.locator('#amount')).toHaveValue(dinheiro(v)); await expect(mundo.p.locator('#desc')).toHaveValue(desc);
});
When('eu anoto mesmo assim', async ({ mundo }) => { await mundo.p.click('#okBtn'); await mundo.p.waitForSelector('#sheet', { state: 'hidden' }); });

