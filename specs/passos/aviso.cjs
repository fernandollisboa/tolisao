const { Given, When, Then, expect } = require('./_mundo.cjs');

const botao = p => p.locator('#mineRows [data-aviso]');
const pedidos = (mundo, rota) => mundo.api.rota(rota).map(x => x.corpo);

Given('que meu celular aceita aviso', async ({ mundo }) => { mundo.celularComAviso = true; });
// já disse sim ao 🔔 num outro evento: o aparelho lembra, e o navegador já deu a permissão
Given('que neste aparelho eu já liguei o aviso no celular', async ({ mundo }) => {
  const a = (mundo.antes ||= {});
  a.tolisa = JSON.stringify({ ...JSON.parse(a.tolisa || '{}'), avisoSim: true });
  mundo.aparelho.push(() => Object.defineProperty(window.Notification, 'permission', { get: () => 'granted' }));
});

Then('Minha conta oferece {string}', async ({ mundo }, txt) => { await expect(botao(mundo.p)).toHaveText(txt); });

When('eu ligo o aviso no celular', async ({ mundo }) => { await botao(mundo.p).click(); });
Then('o botão do aviso sai de Minha conta', async ({ mundo }) => { await expect(botao(mundo.p)).toHaveCount(0); });

Then('o celular fica inscrito pra receber o aviso da/do {word}', async ({ mundo }, nome) => {
  await expect.poll(() => pedidos(mundo, '/inscreve').length).toBe(1);
  const [i] = pedidos(mundo, '/inscreve');
  expect(i).toMatchObject({ sala: mundo.sala, pessoa: mundo.pessoa(nome).id, sub: { endpoint: expect.any(String) } });
  expect(i.tok).toMatch(/^[a-z0-9]{16,64}$/);
});

// o aparelho de antes da correção: o evento sumiu da lista, mas o aviso dele seguia inscrito
Given('que neste aparelho eu esqueci o evento com o aviso da/do {word} ligado', async ({ mundo }, nome) => {
  const a = (mundo.antes ||= {}), k = `tolisa:${mundo.sala}`;
  a[k] = JSON.stringify({ ...JSON.parse(a[k] || '{}'), code: mundo.evento.name, hidden: true, me: mundo.pessoa(nome).id,
    pushOn: mundo.pessoa(nome).id, pushTok: 'segredodoavisodajulia' });
  mundo.aparelho.push(() => { /** @type {any} */ (window).__jaInscrito = true; });
});
When('eu abro o site sem evento', async ({ mundo }) => { await mundo.abre({ semEvento: true }); });

Then('o celular deixa de receber o aviso da/do {word}', async ({ mundo }, nome) => {
  await expect.poll(() => pedidos(mundo, '/desinscreve').length).toBe(1);
  const [d] = pedidos(mundo, '/desinscreve'), [i] = pedidos(mundo, '/inscreve');
  expect(d).toMatchObject({ sala: mundo.sala, pessoa: mundo.pessoa(nome).id, endpoint: 'https://push.exemplo/celular-de-teste' });
  expect(d.tok).toBe(i ? i.tok : 'segredodoavisodajulia'); // o mesmo segredo de quando ligou
});

Then('o/a {word} é avisado/avisada no celular do pagamento da/do {word}', async ({ mundo }, quem, pagou) => {
  await expect.poll(() => pedidos(mundo, '/avisa').length).toBe(1);
  const [{ sala, id }] = pedidos(mundo, '/avisa');
  expect(sala).toBe(mundo.sala);
  const pago = mundo.banco.arvore.rooms[mundo.sala].expenses.find(e => e.id === id);
  expect(pago).toMatchObject({ kind: 'payment', payer: mundo.pessoa(pagou).id, among: [mundo.pessoa(quem).id] });
});

Then('quem divide a/o {string} é avisado no celular', async ({ mundo }, desc) => {
  const gasto = () => mundo.banco.arvore.rooms[mundo.sala].expenses.find(e => e.desc === desc);
  await expect.poll(() => pedidos(mundo, '/avisa').some(x => x.sala === mundo.sala && x.id === gasto()?.id)).toBe(true);
});
// o pedido sai logo depois do sync que gravou: com a edição já no banco, um respiro basta pra ele ter chegado
Then('ninguém é avisado no celular', async ({ mundo }) => {
  await expect.poll(() => mundo.banco.arvore.rooms[mundo.sala].expenses.some(e => e.desc === mundo.descEditada)).toBe(true);
  await mundo.p.waitForTimeout(300);
  expect(pedidos(mundo, '/avisa')).toEqual([]);
});

// o Safari do iPhone fora da tela de início: sem Notification nem PushManager, que só existem no app instalado
Given('que meu celular é um iPhone sem o tô lisa instalado', async ({ mundo }) => {
  mundo.aparelho.push(() => {
    const w = /** @type {any} */ (window);
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' });
    delete w.Notification; delete w.PushManager;
  });
});
// o navegador do Instagram põe "Instagram" no fim do userAgent; push ele também não tem
Given('que meu celular é um iPhone com o link aberto no Instagram', async ({ mundo }) => {
  mundo.aparelho.push(() => {
    const w = /** @type {any} */ (window);
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0.0 (iPhone15,2; iOS 18_0; pt_BR; pt-BR; scale=3.00; 1179x2556)' });
    delete w.Notification; delete w.PushManager;
  });
});
When('eu copio o link pro Safari', async ({ mundo }) => { await mundo.p.click('#instLink'); });
When('eu copio o link do evento pro app instalado', async ({ mundo }) => { await mundo.p.click('#instEvLink'); });
Then('fica copiado o link do evento que já entra como {word}', async ({ mundo }, quem) => {
  await expect.poll(() => mundo.p.evaluate(() => /** @type {any} */ (window).__copiado))
    .toMatch(new RegExp(`^${mundo.base}/(semverba|sextou|fiado)/\\?evento=${mundo.evento.name}&quem=${mundo.pessoa(quem).id}$`));
});
Then('não aparece o passo a passo do Safari', async ({ mundo }) => {
  await expect(mundo.p.locator('#overlay')).not.toContainText('Adicionar à Tela de Início');
});
// o Chrome do Android avisa a página que dá pra instalar; o convite anota quantas vezes foi aberto
Given('que meu navegador oferece instalar o tô lisa', async ({ mundo }) => {
  mundo.aparelho.push(() => addEventListener('DOMContentLoaded', () => {
    const w = /** @type {any} */ (window);
    w.__convites = 0;
    dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }),
      { prompt: () => { w.__convites++; }, userChoice: Promise.resolve({ outcome: 'dismissed' }) }));
  }));
});

Then('aparece o passo a passo de instalar na Tela de Início', async ({ mundo }) => {
  const o = mundo.p.locator('#overlay');
  await expect(o.locator('h2')).toHaveText('Instalar');
  await expect(o).toContainText('aviso só chega com o tô lisa instalado. Copia o link, instala, cola o link lá dentro');
  await expect(o).toContainText('Adicionar à Tela de Início');
});
Then('o celular não fica inscrito pra receber aviso', async ({ mundo }) => { expect(pedidos(mundo, '/inscreve')).toHaveLength(0); });
Then('o navegador me convida a instalar o tô lisa', async ({ mundo }) => {
  expect(await mundo.p.evaluate(() => /** @type {any} */ (window).__convites)).toBe(1);
});

// o instalar mora logo embaixo do subtítulo
const instalar = p => p.locator('#tagline + div #instalar');
When('eu toco em instalar, no topo da nota', async ({ mundo }) => { await instalar(mundo.p).click(); });
When('eu toco em instalar, na tela de início', async ({ mundo }) => { await mundo.p.click('#overlayBox #instalarGate'); });
Then('a nota não oferece instalar', async ({ mundo }) => {
  await expect(mundo.p.locator('#app')).not.toHaveClass(/loading/);
  await expect(instalar(mundo.p)).toBeHidden();
});
Then('aparece o passo a passo do Safari', async ({ mundo }) => {
  const o = mundo.p.locator('#overlay');
  await expect(o.locator('h2')).toHaveText('Instalar');
  await expect(o).toContainText('Adicionar à Tela de Início');
});
// o Safari conta pelo navigator.standalone que a página abriu da Tela de Início
Given('que meu celular é um iPhone com o tô lisa instalado', async ({ mundo }) => {
  mundo.aparelho.push(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' });
    Object.defineProperty(navigator, 'standalone', { get: () => true });
  });
});

// o toque no aviso abre o evento com quem deve no endereço (o sw.js monta ele)
When('eu toco no aviso de mêsversário da dívida da/do {word}', async ({ mundo }, nome) => {
  await mundo.abre({ link: `${mundo.link}&cobra=${mundo.pessoa(nome).id}` });
  await mundo.p.waitForSelector('#app:not(.loading)');
});
When('eu cobro pelo cartão', async ({ mundo }) => {
  await mundo.p.evaluate(() => { window.__aberto = null; });
  await mundo.p.click('#cobraBtn');
});
