const { Given, When, Then, expect, AGORA } = require('./_mundo.cjs');

// o que o aparelho já guardava de outros eventos, antes desta visita (as gavetas se somam)
const naGaveta = (mundo, k, o) => { const a = (mundo.antes ||= {}); a[k] = JSON.stringify({ ...JSON.parse(a[k] || '{}'), ...o }); };
Given('que neste aparelho eu sou {word} no {string}', async ({ mundo }, quem, nome) => {
  const rooms = mundo.banco.arvore.rooms, sala = Object.keys(rooms).find(id => rooms[id].name === nome), ev = rooms[sala];
  naGaveta(mundo, `tolisa:${sala}`, { code: nome, openedAt: AGORA - 86400000, me: ev.people.find(p => p.name === quem).id,
    snapshot: JSON.parse(JSON.stringify({ v: 2, updatedAt: AGORA - 86400000, gone: [], ...ev })) });
});
// a última visita deste aparelho ao evento: o que mudou depois dela ganha marca na lista
Given('que eu vi o evento pela última vez ontem', async ({ mundo }) => { naGaveta(mundo, `tolisa:${mundo.sala}`, { lastSeen: AGORA - 86400000 }); });
Given('que eu já usei a chave pix {string} em outro evento', async ({ mundo }, chave) => { naGaveta(mundo, 'tolisa', { pixKey: chave }); });
Given('que da última vez, em outro evento, eu fui {string}', async ({ mundo }, nome) => { naGaveta(mundo, 'tolisa', { myName: nome }); });
Given('que eu já usei a chave pix {string} como {word}', async ({ mundo }, chave, quem) => { naGaveta(mundo, 'tolisa', { pixKey: chave, pixName: quem }); });
// eventos que só este aparelho conhece, com outra turma: o nome é o mesmo, a pessoa (o id) não
Given('que este aparelho foi {word} em {int} evento(s)', async ({ mundo }, quem, n) => {
  for (let i = 0; i < n; i++) {
    const sala = String(i).repeat(64).slice(0, 64), id = 'velho' + i;
    naGaveta(mundo, `tolisa:${sala}`, { code: 'antigo' + i, openedAt: AGORA - (i + 2) * 86400000, me: id,
      snapshot: { v: 2, name: 'antigo' + i, updatedAt: AGORA - (i + 2) * 86400000, people: [{ id, name: quem, at: 1 }], expenses: [], deleted: [], gone: [] } });
  }
});

// o tempo de antes: as chaves soltas no localStorage (racha:…), antes das duas gavetas. A chave pix no banco
// tem o tok que só este aparelho guardou (a mudança de formato tem unidade em specs/unidade/aparelho.test.mjs)
Given('que este aparelho é do tempo de antes, como {word}, dono/dona da chave pix {string}', async ({ mundo }, quem, chave) => {
  const eu = mundo.pessoa(quem).id, tok = 'tok-antigo';
  mundo.banco.pix(mundo.sala, eu, chave); mundo.banco.arvore.pix[mundo.sala][eu].tok = tok;
  mundo.antes = { [`racha:${mundo.sala}:me`]: eu, [`racha:${mundo.sala}:pixtok:${eu}`]: tok, 'racha:visitas': '4',
    'racha:room': JSON.stringify({ code: mundo.evento.name, id: mundo.sala }) };
});
When('eu abro o evento', async ({ mundo }) => { await mundo.abre(); await mundo.p.waitForSelector('#app:not(.loading)'); });
// antes da lista de eventos, o último aberto morava na gaveta do aparelho
Given('que este aparelho é do tempo de antes da lista, com o {string} aberto por último, como {word}', async ({ mundo }, nome, quem) => {
  mundo.antes = { tolisa: JSON.stringify({ visits: 3, lastRoom: { code: nome, id: mundo.sala } }),
    [`tolisa:${mundo.sala}`]: JSON.stringify({ me: mundo.pessoa(quem).id, snapshot: mundo.evento }) };
});

const salaDe = (mundo, nome) => { const rooms = mundo.banco.arvore.rooms; return Object.keys(rooms).find(id => rooms[id].name === nome); };
Given('que o {string} sumiu', async ({ mundo }, nome) => { delete mundo.banco.arvore.rooms[salaDe(mundo, nome)]; });
// os links de cada coisa em teste, que o aparelho guarda
Given('que eu pedi pra testar a galera de sempre', async ({ mundo }) => { naGaveta(mundo, 'tolisa', { galeraOn: true }); });
Given('que neste aparelho eu me chamo {string}', async ({ mundo }, nome) => { naGaveta(mundo, 'tolisa', { myName: nome }); });
Given('que eu pedi pra testar tudo', async ({ mundo }) => { naGaveta(mundo, 'tolisa', { testesOn: true }); });
Given('que eu pedi pra testar o modo mesa', async ({ mundo }) => { naGaveta(mundo, 'tolisa', { mesaOn: true }); });

// o tema: o botão do pé da nota, e o claro/escuro do celular
When('eu toco no tema', async ({ mundo }) => { await mundo.p.click('#temaBtn'); });
When('eu toco no tema {int} vezes', async ({ mundo }, n) => { for (let i = 0; i < n; i++) await mundo.p.click('#temaBtn'); });
When('o celular passa pro escuro', async ({ mundo }) => { await mundo.p.emulateMedia({ colorScheme: 'dark' }); });
// o dia no relógio do aparelho, ao meio-dia (longe da virada do fuso): vale a partir do próximo carregamento
When('o calendário chega em {string}', async ({ mundo }, dia) => { await mundo.p.context().clock.setSystemTime(Date.parse(`${dia}T12:00:00-03:00`)); });
When('o celular volta pro claro', async ({ mundo }) => { await mundo.p.emulateMedia({ colorScheme: 'light' }); });
Then('o pé da nota diz {string}', async ({ mundo }, txt) => { await expect(mundo.p.locator('#temaBtn')).toHaveText(txt); });
// claro ou escuro pela luz do papel do recibo, do jeito que a pessoa vê
const luzDoPapel = (p) => p.locator('#app').evaluate(el => {
  const [r, g, b] = getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
});
Then('o recibo é claro', async ({ mundo }) => { await expect.poll(() => luzDoPapel(mundo.p)).toBeGreaterThan(0.6); });
Then('o recibo é escuro', async ({ mundo }) => { await expect.poll(() => luzDoPapel(mundo.p)).toBeLessThan(0.2); });
// o admin (admin/, o painel do dono): o botão mora na tela inicial de quem testa tudo
Then('a tela inicial tem o botão do admin', async ({ mundo }) => {
  await expect(mundo.p.getByRole('button', { name: 'admin' })).toBeVisible();
});
Then('a tela inicial não tem o botão do admin', async ({ mundo }) => {
  await expect(mundo.p.locator('#gateCode')).toBeVisible();
  await expect(mundo.p.getByRole('button', { name: 'admin' })).toHaveCount(0);
});
