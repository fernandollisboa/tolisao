// o cron por dentro: as marcas no KV e quanto duram, a cota de 50 fetch, a limpeza do evento apagado, a conta do
// saldo e o mêsversário. Quem é cobrado e quando está em specs/features/cobranca.feature.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import m from './_mundo.cjs';
import { saldo, ultimoNiver, mesversarios } from '../src/index.js';

const { Mundo, SALA, eventoParado, tokDe, brasilia, diaUtc } = m;
const novo = async (t, sala) => {
  const w = await new Mundo().liga();
  if (sala) w.sala = sala(w);
  t.after(() => w.desliga());
  return w;
};
const parado = (dias) => (w) => eventoParado(w.agora, 30, dias);

test('o lembrete do evento parado marca só quem foi lembrado, por 7 dias', async (t) => {
  const w = await novo(t, parado(8));
  await w.inscreve('ana', 1);
  await w.inscreve('bia', 9);
  assert.equal(await w.cron(), 1);
  assert.equal(w.env.KV.m.get(`lembrou:${SALA}:ana`).ttl, 7 * 86400);
  assert.equal(w.env.KV.m.has(`lembrou:${SALA}:bia`), false);
});

test('o cron que não cobra ninguém não grava nada: já lembrado, ou evento mexido na semana', async (t) => {
  const w = await novo(t, parado(8));
  await w.inscreve('ana', 1);
  await w.cron();
  assert.equal(await w.cron(), 0);
  assert.equal(w.env.KV.gravacoes, w.gravacoesAntes);

  const mexido = await novo(t, parado(6));
  await mexido.inscreve('ana', 1);
  assert.equal(await mexido.cron(), 0);
  assert.equal(mexido.env.KV.gravacoes, mexido.gravacoesAntes);
});

test('a cobrança cabe nos 50 fetch por execução do plano grátis', async (t) => {
  const w = await novo(t, parado(8));
  // 40 eventos, a Ana inscrita em 2 aparelhos em cada: lendo todos, passaria de 120 chamadas
  for (let i = 0; i < 40; i++)
    for (let k = 0; k < 2; k++) await w.inscreve('ana', k * 100 + i, tokDe('ana'), i.toString(16).padStart(64, '0'));
  assert.ok((await w.cron()) > 0);
  assert.ok(w.lidas + w.enviados.length <= 50, `${w.lidas} leituras + ${w.enviados.length} pushes`);
});

// o evento sumiu do banco (a limpeza dos 2 anos, ou apagado na mão): as inscrições dele saem, e o tok de quem ficou
// sem nenhuma. A de menos de um dia fica, porque o evento novo pode ainda não ter chegado no banco (9f63e34)
for (const [caso, montagem, ana, tokAna, tokBia] of [
  ['apagado: a inscrição velha sai e leva o tok', { banco: null, ana: [[1, 2]], bia: [[9, 2]] }, [], false, false],
  [
    'apagado: a de hoje fica, e o tok com ela',
    {
      banco: null,
      ana: [
        [1, 2],
        [2, 0],
      ],
      bia: [],
    },
    [2],
    true,
    false,
  ],
  ['banco fora do ar não é evento apagado', { banco: 503, ana: [[1, 2]], bia: [] }, [1], true, false],
])
  test(`evento que sumiu do banco, ${caso}`, async (t) => {
    const w = await novo(t);
    for (const quem of ['ana', 'bia'])
      for (const [n, dias] of montagem[quem]) {
        await w.inscreve(quem, n);
        w.envelhece(quem, n, dias);
      }
    if (montagem.banco === 503) w.bancoFora = true;
    else w.sala = null;
    assert.equal(await w.cron(), 0);
    assert.equal(w.enviados.length, 0);
    assert.deepEqual(await w.aparelhos('ana'), ana);
    assert.equal(!!(await w.env.KV.get(`tok:${SALA}:ana`)), tokAna, 'tok da Ana');
    assert.equal(!!(await w.env.KV.get(`tok:${SALA}:bia`)), tokBia, 'tok da Bia');
  });

// ---------- o saldo: a mesma conta do app (o specs/unidade/conta.test.mjs compara as três cópias em salas sorteadas) ----------
const gente = (...ns) => ns.map((n) => ({ id: n.toLowerCase(), name: n }));

test('saldo: partes que fecham, centavo que sobra, item apagado, gente que sumiu, e o Firebase em objeto de índices', () => {
  const g = (id, amount, payer, among, shares) => ({ id, amount, payer, among, ...(shares && { shares }), at: 1 });
  const sala = {
    people: gente('Ana', 'Bia', 'Caio'),
    expenses: [
      g('a', 10, 'ana', ['ana', 'bia', 'caio']),
      g('b', 10, 'bia', ['ana', 'bia'], { ana: 700, bia: 300 }),
      g('c', 10, 'bia', ['ana', 'bia'], { ana: 1, bia: 1 }), // partes que não fecham: divide igual
      g('x', 99, 'caio', ['ana']),
      g('d', 5, 'ana', ['fantasma']),
    ],
    deleted: ['x'],
  };
  for (const e of sala.expenses) e.among = { ...e.among };
  assert.deepEqual(
    ['ana', 'bia', 'caio'].map((p) => saldo(sala, p)),
    [-534, 867, -333],
  );
});

test('saldo: até 2 centavos ninguém deve nada', () => {
  const sala = {
    people: gente('Ana', 'Bia', 'Caio'),
    expenses: [
      { id: 'a', amount: 10, payer: 'ana', among: ['ana', 'bia'], at: 1 },
      { id: 'b', kind: 'payment', amount: 4.98, payer: 'bia', among: ['ana'], at: 2 },
    ],
  };
  assert.deepEqual(
    ['ana', 'bia', 'caio'].map((p) => saldo(sala, p)),
    [0, 0, 0],
  );
});

// ---------- o mêsversário ----------
test('ultimoNiver: aos 15 dias e depois todo mês, no dia de Brasília', () => {
  for (const [comecou, hoje, esperado] of [
    ['2026-03-01', '2026-03-15', null],
    ['2026-03-01', '2026-03-16', ['2026-03-16', 0]],
    ['2026-03-01', '2026-03-31', ['2026-03-16', 0]],
    ['2026-03-01', '2026-04-01', ['2026-04-01', 1]],
    ['2026-03-01', '2026-06-03', ['2026-06-01', 3]],
    ['2026-01-31', '2026-02-28', ['2026-02-28', 1]],
    ['2026-01-31', '2026-03-31', ['2026-03-31', 2]],
    ['2026-03-01 22:00', '2026-03-15 22:00', null], // 22h em Brasília já é o dia seguinte em UTC
  ])
    assert.deepEqual(
      ultimoNiver(brasilia(comecou), brasilia(hoje)),
      esperado && { dia: diaUtc(esperado[0]), meses: esperado[1] },
      `${comecou} → ${hoje}`,
    );
});

test('mesversarios: é de quem recebe, conta do último gasto da dívida e vale por uma semana', () => {
  const sala = {
    people: gente('Ana', 'Bia'),
    expenses: [
      { id: 'g1', amount: 30, payer: 'ana', among: ['ana', 'bia'], at: brasilia('2026-03-01') },
      { id: 'pg', kind: 'payment', amount: 5, payer: 'bia', among: ['ana'], at: brasilia('2026-03-31') },
      { id: 'apagado', amount: 8, payer: 'bia', among: ['ana', 'bia'], at: brasilia('2026-03-30') },
    ],
    deleted: ['apagado'],
  };
  const da = (pessoa, dia) => mesversarios(sala, pessoa, brasilia(dia));
  const umMes = [{ devedor: 'bia', dia: diaUtc('2026-04-01'), meses: 1 }];
  assert.deepEqual(da('ana', '2026-04-01'), umMes);
  assert.deepEqual(da('ana', '2026-04-07'), umMes);
  assert.deepEqual(da('ana', '2026-04-08'), []);
  assert.deepEqual(da('bia', '2026-04-01'), []);
  sala.expenses.push({
    id: 'pg2',
    kind: 'payment',
    amount: 10,
    payer: 'bia',
    among: ['ana'],
    at: brasilia('2026-03-31'),
  });
  assert.deepEqual(da('ana', '2026-04-01'), []);
});

test('a marca do mêsversário vale 8 dias, e num evento parado ele vale pelo lembrete da semana (#469)', async (t) => {
  const w = await novo(t, parado(15));
  await w.inscreve('ana', 1);
  assert.equal(await w.cron(), 1);
  const marca = [...w.env.KV.m.keys()].find((k) => k.startsWith(`niver:${SALA}:ana:bia:`));
  assert.ok(marca, 'não achei a marca niver:… da Bia pra Ana');
  assert.equal(w.env.KV.m.get(marca).ttl, 8 * 86400);
  assert.equal(w.env.KV.m.get(`lembrou:${SALA}:ana`)?.ttl, 7 * 86400);
  // no dia seguinte o evento segue parado: o lembrete não vem colado no mêsversário
  w.agora += 86400 * 1000;
  w.agoraFixo = true;
  assert.equal(await w.cron(), 0);
});

test('o mêsversário de evento mexido não marca o lembrete, e a marca que já está lá não se regrava', async (t) => {
  const mexido = await novo(t, parado(15));
  mexido.sala.updatedAt = mexido.agora - 86400 * 1000;
  await mexido.inscreve('ana', 1);
  assert.equal(await mexido.cron(), 1);
  assert.equal(mexido.env.KV.m.has(`lembrou:${SALA}:ana`), false);

  const lembrado = await novo(t, parado(15));
  await lembrado.inscreve('ana', 1);
  lembrado.env.KV.poe(`lembrou:${SALA}:ana`, '1');
  assert.equal(await lembrado.cron(), 1);
  assert.equal(lembrado.env.KV.gravacoes - lembrado.gravacoesAntes, 1, 'só a marca do mêsversário');
});

test('a inscrição torta no KV é pulada pelo cron', async (t) => {
  const w = await novo(t, parado(8));
  w.env.KV.poe('sub:curta:ana:x', '{}');
  w.env.KV.poe(`sub:${SALA}:Ana!:x`, '{}');
  assert.equal(await w.cron(), 0);
  assert.equal(w.lidas, 0);
});
