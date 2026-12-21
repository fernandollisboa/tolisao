// salas sorteadas pros testes de propriedade: semente fixa, então a mesma rodada sai igual em toda máquina.
// Falhou? A mensagem diz a semente da sala: `sala(semente)` refaz ela.

/** gerador de números com semente (LCG): 0 ≤ n < 1 */
export function sorteio(semente) {
  let s = semente >>> 0 || 1;
  const n = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const int = (a, b) => a + Math.floor(n() * (b - a + 1));
  const um = (lista) => lista[int(0, lista.length - 1)];
  const alguns = (lista, min = 1) => {
    const embaralhada = [...lista].sort(() => n() - 0.5);
    return embaralhada.slice(0, int(Math.min(min, lista.length), lista.length));
  };
  return { n, int, um, alguns };
}

const letras = 'abcdefghijklmnopqrstuvwxyz0123456789';
const NOMES = ['Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fê', 'Gabi', 'Hugo', 'Iara', 'João', 'Kiko', 'Lia'];

/** uma sala no formato que o app grava no banco: gente, gastos (igual, com partes, empréstimo, pagamento),
 *  gente que saiu e continua nos gastos, partes que não fecham, itens apagados */
export function sala(semente) {
  const { n, int, um, alguns } = sorteio(semente);
  // metade das salas tem id só de números, que o objeto do JS põe na frente das outras chaves (#452): a conta anda
  // na ordem da turma, e o diferencial confere isso
  const numeros = n() < 0.5;
  const id = (k = 8) =>
    numeros && n() < 0.5 ? String(int(1, 10 ** k - 1)) : Array.from({ length: k }, () => um([...letras])).join('');
  const people = Array.from({ length: int(2, 7) }, (_, i) => ({ id: id(), name: NOMES[i], at: 1000 + i }));
  // quem saiu da turma e ficou nos gastos antigos (o banco aceita: o id é válido)
  const fora = n() < 0.2 ? [id()] : [];
  const ids = [...people.map((p) => p.id), ...fora];
  const expenses = Array.from({ length: int(0, 12) }, (_, i) => {
    const among = alguns(ids),
      payer = um(ids),
      cents = um([int(1, 9), int(10, 999), int(1000, 99999), int(100000, 999999999)]),
      e = { id: id(), desc: `gasto ${i}`, amount: cents / 100, payer, among, at: 2000 + i };
    const tipo = n();
    if (tipo < 0.15) Object.assign(e, { kind: 'payment', among: [um(ids.filter((x) => x !== payer))] });
    else if (tipo < 0.45) {
      // partes por pessoa: quase sempre fecham o valor, às vezes não (aí o app divide igual)
      e.shares = {};
      let resta = cents;
      among.forEach((x, j) => {
        const p = j === among.length - 1 ? resta : int(0, resta);
        e.shares[x] = p;
        resta -= p;
      });
      if (n() < 0.15) e.shares[among[0]] += int(1, 50);
    }
    return e;
  });
  const deleted =
    n() < 0.3
      ? alguns(
          expenses.map((e) => e.id),
          0,
        ).slice(0, 2)
      : [];
  return { v: 2, name: 'evento', updatedAt: 5000, people, expenses, deleted, gone: [] };
}
