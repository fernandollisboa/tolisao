// as regras do database.rules.json rodadas aqui, como o Firebase roda, sem o emulador (que é Java e pesa).
// Usam: o _regras.cjs (o pix) e o specs/unidade (o clean() contra o .validate das salas).
// Só o que as nossas regras usam: val, exists, isString, isNumber, child, parent, hasChildren e o .matches() da string.

/** o newData/data do Firebase em volta de um valor; `pai` é o snapshot de cima (o parent()) */
const snap = (v, pai = null) => {
  const s = {
    val: () => v ?? null,
    exists: () => v != null,
    isString: () => typeof v === 'string',
    isNumber: () => typeof v === 'number',
    child: (k) => snap(v?.[k], s),
    parent: () => pai,
    hasChildren: (ks) => ks.every((k) => v?.[k] != null),
  };
  return s;
};

/** uma expressão de regra (".write", ".validate") com as variáveis ($room, data, newData…): true ou false */
const avalia = (expr, vars) => {
  if (typeof expr === 'boolean') return expr;
  String.prototype.matches = function (re) { return re.test(String(this)); };
  try { return new Function(...Object.keys(vars), `return (${expr});`)(...Object.values(vars)) === true; }
  finally { delete String.prototype.matches; }
};

/** o .validate de cada nó gravado, do `no` (a regra) pra baixo, como o Firebase faz num PUT do `valor` inteiro.
 *  Filho sem regra própria cai no curinga ($i, $outro…), que vira variável com o nome da chave; sem curinga, passa.
 *  Devolve a lista do que foi recusado, com o caminho (vazia: aceitou) */
function valida(no, valor, vars = {}, caminho = '', pai = null) {
  if (valor == null) return []; // o Firebase não guarda null: nada a validar
  const novo = snap(valor, pai), erros = [];
  if ('.validate' in no && !avalia(no['.validate'], { ...vars, newData: novo })) erros.push(caminho || '/');
  if (typeof valor !== 'object') return erros;
  const curinga = Object.keys(no).find((k) => k.startsWith('$'));
  for (const [k, v] of Object.entries(valor)) {
    const r = no[k] ?? (curinga && no[curinga]);
    if (r) erros.push(...valida(r, v, no[k] ? vars : { ...vars, [curinga]: k }, `${caminho}/${k}`, novo));
  }
  return erros;
}

module.exports = { snap, avalia, valida };
