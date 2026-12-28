// quem deve toca em "quitei" e quem recebe toca em "recebi", cada um no seu aparelho e quase juntos: o banco tem que
// ficar com um pagamento só, senão a dívida vira ao contrário (#477). Aqui rodam o sync() e o marcaPago() de verdade,
// um por aparelho, contra o banco falso com a rede demorando
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { doApp } from './_recorte.mjs';

const { Banco } = createRequire(import.meta.url)('../_banco.cjs');
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const CONTA = ['MIGALHA', 'centavos', 'okId', 'apara', 'str', 'RACHA_MAX', 'clean', 'poda', 'canon', 'merge'].concat(
  ['shares', 'shareOf', 'balances', 'semMigalha', 'soma', 'settlements', 'nameOf', 'sorteia', 'uid'],
  ['CURRENCY', 'reais', 'comSifrao'],
);
const SYNC = ['DB', 'REDE_MS', 'SEM_REDE', 'roomUrl', 'noBanco', 'baixa', 'apiPut', 'renomeia', 'sync'].concat([
  'syncFresco',
  'commit',
  'marcaPago',
  'mesmaDupla',
  'semDobro',
  'lePorSubir',
  'guardaPorSubir',
  'junta',
]);
// o que o sync e o quitar usam da página. O prazo da rede não segura o processo do teste aberto
const PAGINA = `
  let groupId = null, state = null, me = null, saving = false, deNovo = false, emCurso = Promise.resolve(), desenhado = '', porSubir = {};
  const renomes = {}, aAvisar = new Set(), avisos = [], anim = { riscos: new Map() }, gaveta = {};
  const setTimeout = (f, ms) => globalThis.setTimeout(f, ms).unref();
  const fetch = (...a) => aba.rede(...a);
  const room = () => gaveta, setRoom = (k, v) => { gaveta[k] = structuredClone(v); };
  const cacheSave = () => setRoom('snapshot', state), render = () => {}, avisaPagos = () => {}, sincronizou = () => {};
  const setStatus = () => {}, cutucaApi = () => aAvisar.clear(), showLost = () => { aba.sumiu = true; }, toast = (t) => avisos.push(t);
  const semCartao = () => true, fechaPorFora = () => {}, $ = () => null;
  const aba = { avisos, gaveta, get state() { return state; }, get parado() { return !saving; },
    entra(sala, quem, s) { groupId = sala; me = quem; state = s; porSubir = lePorSubir(gaveta.unsentPays); } };
`;

const pessoas = [
  { id: 'ana', name: 'Ana', at: 1 },
  { id: 'bia', name: 'Bia', at: 2 },
  { id: 'caio', name: 'Caio', at: 3 },
];
const gasto = (id, reais, payer, among) => ({ id, desc: id, amount: reais, payer, among, at: 10 });
/** a Ana pagou R$ 100,00 dela com a Bia: a Bia deve R$ 50,00 pra Ana */
const CHURRAS = {
  v: 2,
  name: 'churras',
  updatedAt: 1,
  people: pessoas,
  expenses: [gasto('g1', 100, 'ana', ['ana', 'bia'])],
};

/** um evento no banco falso e quantos aparelhos quiser nele, cada um com a rede dele */
function evento(sala = CHURRAS) {
  const banco = new Banco(),
    id = banco.sala(structuredClone(sala));
  /** @param {number} rede ida e volta em ms; com `semRede`, todo pedido falha */
  const aparelho = (quem, rede) => {
    const app = doApp([...CONTA, ...SYNC], PAGINA, ['aba']),
      { aba } = app;
    aba.entra(id, quem, structuredClone(app.clean(sala)));
    aba.rede = async (url, op) => {
      if (aba.semRede) throw new Error('sem rede');
      await espera(rede / 2);
      const u = new URL(url),
        cab = Object.fromEntries(Object.entries(op.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      const r = await banco.responde(op.method || 'GET', u.pathname + u.search, cab, op.body);
      await espera(rede / 2);
      const etag = r.cabecalhos?.etag ?? null;
      return { ok: r.status < 300, status: r.status, json: async () => r.corpo, headers: { get: () => etag } };
    };
    /** toca em quitei (ou recebi) e espera subir */
    const paga = async (cents, de = 'bia', pra = 'ana', perdoa = false) => {
      const pago = await app.marcaPago(de, pra, cents, perdoa);
      if (pago) app.commit();
      while (!aba.parado) await espera(1);
      return pago;
    };
    return { ...app, aba, paga };
  };
  const noBanco = () => app0.clean(banco.arvore.rooms[id]);
  const app0 = doApp(CONTA, 'let state = null;');
  return {
    id,
    banco,
    aparelho,
    anota: (...e) => banco.arvore.rooms[id].expenses.push(...e),
    pagos: () =>
      noBanco()
        .expenses.filter((e) => e.kind === 'payment')
        .map((e) => app0.centavos(e)),
    falta: () => app0.settlements(app0.balances(noBanco()), noBanco()).map((t) => [t.from, t.to, t.cents]),
  };
}

test('os dois marcando quase juntos: um pagamento só, seja qual for a rede e o intervalo', async () => {
  // um cenário por combinação, todos ao mesmo tempo. A rede vai de igual nos dois a bem mais lenta num deles
  const casos = [];
  for (const [redeBia, redeAna] of [
    [20, 20],
    [100, 100],
    [20, 100],
    [100, 20],
  ])
    for (const intervalo of [0, 5, 10, 20, 30, 50, 80, 120, 180])
      for (const quem of ['bia', 'ana']) casos.push({ redeBia, redeAna, intervalo, primeiro: quem });
  await Promise.all(
    casos.map(async (c) => {
      const ev = evento(),
        bia = ev.aparelho('bia', c.redeBia),
        ana = ev.aparelho('ana', c.redeAna);
      const [um, outro] = c.primeiro === 'bia' ? [bia, ana] : [ana, bia];
      await Promise.all([um.paga(5000), espera(c.intervalo).then(() => outro.paga(5000))]);
      assert.deepEqual(ev.pagos(), [5000], JSON.stringify(c));
      assert.deepEqual(ev.falta(), [], JSON.stringify(c));
      // e as duas notas ficam iguais ao banco
      for (const x of [bia, ana]) {
        await x.sync();
        assert.deepEqual(x.settlements(x.balances(x.aba.state)), [], JSON.stringify(c));
      }
    }),
  );
});

test('rede lenta de verdade: a mesma tabela da #477, com o tempo encolhido', async () => {
  // 1 s de ida e volta vira 100 ms; os intervalos, de 0 a 2,5 s
  await Promise.all(
    [0, 30, 60, 100, 150, 250].map(async (intervalo) => {
      const ev = evento(),
        bia = ev.aparelho('bia', 100),
        ana = ev.aparelho('ana', 100);
      await Promise.all([bia.paga(5000), espera(intervalo).then(() => ana.paga(5000))]);
      assert.deepEqual([ev.pagos(), ev.falta()], [[5000], []], `${intervalo} ms`);
    }),
  );
});

/** a Bia toca, e o pagamento da Ana entra entre a leitura e a gravação dela */
const noMeio = async (ev, quem, cents, reais, perdoa) => {
  ev.banco.noMeio = () => {
    ev.anota({ ...gasto('dela', reais, 'bia', ['ana']), kind: 'payment', by: 'Ana', byId: 'ana' });
    return true;
  };
  await quem.paga(cents, 'bia', 'ana', perdoa);
};

test('o que já entrou do outro lado desconta do meu', async (t) => {
  for (const [nome, meu, dela, pagos, falta, aviso] of [
    ['os dois marcaram tudo', 5000, 50, [5000], [], 'Esse pagamento já tava marcado'],
    ['ela marcou uma parte, eu tudo', 5000, 20, [2000, 3000], [], 'Parte já tava marcada: ficou R$ 30,00'],
    ['eu marquei uma parte, ela tudo', 2000, 50, [5000], [], 'Esse pagamento já tava marcado'],
    ['duas partes que cabem na dívida', 2000, 20, [2000, 2000], [['bia', 'ana', 1000]], undefined],
    ['sobrou só migalha', 5000, 49.99, [4999], [], 'Esse pagamento já tava marcado'],
  ])
    await t.test(nome, async () => {
      const ev = evento(),
        bia = ev.aparelho('bia', 4);
      await noMeio(ev, bia, meu, dela);
      assert.deepEqual(
        ev.pagos().sort((a, b) => a - b),
        pagos,
      );
      assert.deepEqual(ev.falta(), falta);
      assert.deepEqual(
        bia.aba.avisos.map((x) => x.replace(/\s/g, ' ')),
        aviso ? [aviso] : [],
      );
      await bia.sync(); // o que subiu não se confere mais
      assert.equal(bia.aba.gaveta.unsentPays, undefined);
    });
});

test('o perdão não soma com o quitei do outro', async () => {
  const ev = evento(),
    ana = ev.aparelho('ana', 4);
  await noMeio(ev, ana, 5000, 50, true);
  assert.deepEqual([ev.pagos(), ev.falta()], [[5000], []]);
});

test('gasto novo no meio não muda o que já foi pago', async () => {
  // a dívida cresceu e a Ana já tinha marcado os 50 de antes: o meu é o mesmo pagamento, e os 30 novos seguem devidos
  const ev = evento(),
    bia = ev.aparelho('bia', 4);
  ev.banco.noMeio = () => {
    ev.anota({ ...gasto('dela', 50, 'bia', ['ana']), kind: 'payment' }, gasto('g2', 60, 'ana', ['ana', 'bia']));
    return true;
  };
  await bia.paga(5000);
  assert.deepEqual([ev.pagos(), ev.falta()], [[5000], [['bia', 'ana', 3000]]]);
});

test('gasto novo que troca quem paga quem não some com o pagamento', async () => {
  // a Bia pagou os 50 da Ana; no meio, a Ana ficou devendo pro Caio, e o acerto passou a ser Bia → Caio
  const ev = evento(),
    bia = ev.aparelho('bia', 4);
  ev.banco.noMeio = () => {
    ev.anota(gasto('g2', 50, 'caio', ['ana']));
    return true;
  };
  await bia.paga(5000);
  assert.deepEqual([ev.pagos(), ev.falta()], [[5000], [['ana', 'caio', 5000]]]);
  assert.deepEqual(bia.aba.avisos, []);
});

test('dois pagamentos iguais em horas diferentes contam os dois', async () => {
  const ev = evento(),
    bia = ev.aparelho('bia', 4),
    ana = ev.aparelho('ana', 4);
  await bia.paga(5000);
  ev.anota(gasto('g2', 100, 'ana', ['ana', 'bia']));
  await ana.paga(5000);
  assert.deepEqual([ev.pagos(), ev.falta()], [[5000, 5000], []]);
  // e duas metades iguais, uma atrás da outra, no mesmo aparelho
  const ev2 = evento(),
    bia2 = ev2.aparelho('bia', 4);
  await bia2.paga(2500);
  await bia2.paga(2500);
  assert.deepEqual([ev2.pagos(), ev2.falta()], [[2500, 2500], []]);
});

test('sem rede: o quitei fica no aparelho e se confere quando sobe, mesmo depois de fechar o app', async () => {
  for (const [marcouAntes, pagos] of [
    [false, [2000, 3000]],
    [true, [5000]],
  ]) {
    const ev = evento(),
      bia = ev.aparelho('bia', 4);
    bia.aba.semRede = true;
    await bia.paga(2000);
    await bia.paga(3000); // e o resto, ainda sem rede
    assert.deepEqual(ev.pagos(), []);
    assert.deepEqual(bia.settlements(bia.balances(bia.aba.state)), []);
    // fechou e abriu: a nota e o que falta subir vêm da gaveta
    bia.aba.entra(ev.id, 'bia', bia.clean(bia.aba.gaveta.snapshot));
    if (marcouAntes) await ev.aparelho('ana', 4).paga(5000);
    bia.aba.semRede = false;
    await bia.sync();
    assert.deepEqual([ev.pagos(), ev.falta()], [pagos, []]);
    await bia.sync();
    assert.equal(bia.aba.gaveta.unsentPays, undefined);
  }
});

test('gravou e a resposta se perdeu: o pagamento fica, um só', async () => {
  const ev = evento(),
    bia = ev.aparelho('bia', 4),
    rede = bia.aba.rede;
  bia.aba.rede = async (url, op) => {
    const r = await rede(url, op);
    if (op.method === 'PUT') throw new Error('a resposta não chegou');
    return r;
  };
  await bia.paga(5000);
  bia.aba.rede = rede;
  await bia.sync();
  assert.deepEqual([ev.pagos(), ev.falta()], [[5000], []]);
  assert.deepEqual(bia.aba.avisos, []);
});

test('o que está estragado na gaveta não trava o sync', () => {
  const { lePorSubir } = evento().aparelho('bia', 0);
  const bom = { owed: 5000, seen: [] };
  assert.deepEqual(lePorSubir({ pg1: bom, 'x<y': bom, pg2: null, pg3: { owed: 1 }, pg4: { owed: 'a', seen: [] } }), {
    pg1: bom,
  });
  assert.deepEqual(lePorSubir(undefined), {});
  assert.deepEqual(lePorSubir('oi'), {});
});

// trocar de evento sem recarregar, com o sync do evento de antes em voo: a resposta que chega é da sala velha, e não
// pode entrar na nota nova (#479). O fim do sync roda de novo, pro evento novo
const PRAIA = { v: 2, name: 'praia', updatedAt: 1, people: [{ id: 'zeca', name: 'Zeca', at: 1 }], expenses: [] };
const duda = { id: 'duda', name: 'Duda', at: 2 };

test('trocou de evento no meio do sync: um evento não entra no outro', async (t) => {
  /** abre a praia no aparelho, com a Duda anotada aqui e ainda não no banco */
  const troca = (ev, x, praia) => x.aba.entra(praia, 'zeca', x.clean({ ...PRAIA, people: [...PRAIA.people, duda] }));
  const confere = (ev, x, praia) => {
    const sala = x.clean(ev.banco.arvore.rooms[praia]);
    assert.deepEqual(
      sala.people.map((p) => p.id),
      ['zeca', 'duda'],
    );
    assert.deepEqual(sala.expenses, []);
    assert.deepEqual(
      x.aba.state.people.map((p) => p.id),
      ['zeca', 'duda'],
    );
    assert.equal(x.aba.sumiu, undefined);
  };
  for (const ms of [0, 5, 15, 25, 35])
    await t.test(`troca ${ms} ms depois do poll sair`, async () => {
      const ev = evento(),
        praia = ev.banco.sala(structuredClone(PRAIA)),
        bia = ev.aparelho('bia', 40);
      const antes = structuredClone(ev.banco.arvore.rooms[ev.id]);
      bia.sync();
      await espera(ms);
      troca(ev, bia, praia);
      while (!bia.aba.parado) await espera(1);
      confere(ev, bia, praia);
      assert.deepEqual(ev.banco.arvore.rooms[ev.id], antes);
    });
  await t.test('troca com a gravação levando 412', async () => {
    const ev = evento(),
      praia = ev.banco.sala(structuredClone(PRAIA)),
      bia = ev.aparelho('bia', 4);
    bia.aba.state.expenses.push(gasto('g2', 30, 'bia', ['ana', 'bia']));
    // a Ana anota no churras enquanto a Bia grava, e a Bia vai pra praia antes da resposta
    ev.banco.noMeio = () => {
      ev.anota(gasto('g3', 20, 'ana', ['ana', 'caio']));
      troca(ev, bia, praia);
      return true;
    };
    await bia.sync();
    while (!bia.aba.parado) await espera(1);
    confere(ev, bia, praia);
    assert.deepEqual(
      ev.banco.arvore.rooms[ev.id].expenses.map((e) => e.id),
      ['g1', 'g3'],
    );
  });
  await t.test('o evento de antes sumiu do banco: a nota nova não diz que sumiu', async () => {
    const ev = evento(),
      praia = ev.banco.sala(structuredClone(PRAIA)),
      bia = ev.aparelho('bia', 40);
    delete ev.banco.arvore.rooms[ev.id];
    bia.sync();
    await espera(5);
    troca(ev, bia, praia);
    while (!bia.aba.parado) await espera(1);
    confere(ev, bia, praia);
  });
});

test('trocou de evento enquanto o quitei conferia: o pagamento não cai no outro', async () => {
  // a mesma turma nos dois eventos (o trazer a turma): a Bia deve pra Ana nos dois
  const ev = evento(),
    praia = ev.banco.sala(structuredClone({ ...CHURRAS, name: 'praia' })),
    bia = ev.aparelho('bia', 40);
  const pago = bia.marcaPago('bia', 'ana', 5000, false);
  await espera(5);
  bia.aba.entra(praia, 'bia', bia.clean({ ...CHURRAS, name: 'praia' }));
  assert.equal(await pago, false);
  while (!bia.aba.parado) await espera(1);
  assert.deepEqual(
    bia.aba.state.expenses.map((e) => e.id),
    ['g1'],
  );
  assert.deepEqual(ev.pagos(), []);
});

// o sync pedido no meio de outro roda de novo no fim (o deNovo). Aqui não tem poll, e a mudança vai pelo commit(), como
// a edição e o apagar: o anotar não serve pra conferir, que o syncFresco() dele fica esperando e sobe o gasto sozinho (#490)
test('o que mudou enquanto o anterior ainda gravava sobe junto, sem esperar o poll', async () => {
  const ev = evento(),
    bia = ev.aparelho('bia', 4);
  const anota = (id) => {
    bia.aba.state.expenses.push(gasto(id, 20, 'bia', ['ana', 'bia']));
    bia.commit();
  };
  ev.banco.segura();
  anota('cerveja');
  while (!ev.banco.presas && !bia.aba.parado) await espera(1);
  anota('gelo');
  assert.equal(ev.banco.solta(), 1, 'a primeira gravação não ficou presa');
  while (!bia.aba.parado) await espera(1);
  assert.deepEqual(
    ev.banco.arvore.rooms[ev.id].expenses.map((e) => e.id),
    ['g1', 'cerveja', 'gelo'],
  );
});
