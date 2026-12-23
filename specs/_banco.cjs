const fs = require('fs'), path = require('path');
const { createHash } = require('crypto');
const { pega, comoFirebase, podeLer, podeGravar } = require('./_avalia.cjs');
const sha256 = t => createHash('sha256').update(t).digest('hex');
// as regras de verdade: toda leitura e escrita passa pelo .read/.write/.validate do database.rules.json, rodado
// pelo _avalia.cjs. Regra nova que recusa o que o app grava quebra o cenário aqui, e não o app no ar
const REGRAS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'database.rules.json'), 'utf8'));
// o Firebase não grava null, lista vazia nem objeto vazio: o que o app grava assim volta sem a chave no GET
// (o comoFirebase). Guardar como veio escondia a sala regravada a cada poll (#427)

class Banco {
  constructor(op = {}) { this.arvore = { rooms: {}, pix: {}, fotos: {}, visitas: {} }; this.listagens = 0; this.atrasoPix = op.atrasoPix || 0; this.congelado = !!op.congelado; }
  sala(dados) { const id = sha256(dados.name); this.arvore.rooms[id] = dados; return id; }
  pix(sala, pessoa, key) { (this.arvore.pix[sala] ||= {})[pessoa] = { key, tok: 'tokdeoutroaparelho' }; }
  // a gravação da sala só volta quando o passo soltar: espera por estado, e não um atraso fixo que
  // ora sobra (segundos à toa no CI), ora falta (a corrida que o cenário testa nem acontece)
  segura() { this.presas = 0; this.presa = new Promise(ok => { this.solta = () => { this.presa = null; ok(); return this.presas; }; }); }
  // a rede lenta segura o pix (GET ou PUT) até o passo soltar: espera por estado, e não um atraso fixo
  prendePix(m) { let solta; const p = new Promise(ok => { solta = ok; }); this.pixPreso = { m, p, solta }; }
  soltaPix() { const s = this.pixPreso?.solta; this.pixPreso = null; s?.(); }
  // a leitura da sala sai do banco na hora e só chega quando o passo soltar: o poll em voo no 3G do bar,
  // trazendo a sala de antes do que o outro aparelho gravar no meio. Só a próxima leitura fica presa
  prendeLeitura() { this.lidasPresas = 0; this.leituraPresa = new Promise(ok => { this.soltaLeitura = () => { this.leituraPresa = null; ok(); }; }); }
  pega(partes) { return pega(this.arvore, partes); }
  // o PUT que as regras deixaram: grava (ou apaga, se null) no caminho
  poe(partes, v) {
    // a árvore é objeto comum: __proto__ no caminho mexeria no protótipo de todo objeto do processo
    if (partes.some(p => p === '__proto__' || p === 'constructor' || p === 'prototype')) return;
    const pai = partes.slice(0, -1).reduce((n, p) => (n[p] ||= {}), this.arvore), k = partes.at(-1);
    if (v == null) delete pai[k]; else pai[k] = v;
  }
  // o que o Firebase faria com o PUT: 401 se as regras recusam
  recusa(partes, v) { return !podeGravar(REGRAS, this.arvore, partes, v); }

  // o banco inteiro numa função: (método, caminho, cabeçalhos, corpo) → { status, corpo, cabecalhos }.
  // Quem fala HTTP é quem chama: a rota do playwright (liga) e o npm run dev (_serve.cjs)
  async responde(m, caminho, cab, texto) {
    const [rota, busca = ''] = caminho.split('?'), silencio = new URLSearchParams(busca).get('print') === 'silent';
    const partes = rota.replace(/\.json$/, '').split('/').filter(Boolean);
    const json = (status, v) => ({ status, corpo: v });
    const nega = () => json(401, { error: 'Permission denied' });
    // nenhuma regra nossa deixa gravar nessas chaves, e aqui elas viram o protótipo (o Firebase só as guardaria)
    if (partes.some(p => p === '__proto__' || p === 'constructor' || p === 'prototype')) return nega();
    if (partes[0] === 'pix') {
      if (this.atrasoPix) await new Promise(ok => setTimeout(ok, this.atrasoPix));
      if (this.pixPreso?.m === m) await this.pixPreso.p;
      // a rede engasgou: o banco não responde a chave (como um 5xx do Firebase no bar)
      if (this.pixFora && m === 'GET') { this.pixFalhas = (this.pixFalhas || 0) + 1; return json(503, { error: 'fora do ar' }); }
      if (m === 'GET') return podeLer(REGRAS, this.arvore, partes) ? json(200, this.pega(partes)) : nega();
      // o app só grava a pessoa inteira ({key, tok}): o .write fica no nó da pessoa
      const novo = comoFirebase(JSON.parse(texto || 'null')) ?? null;
      if (m !== 'PUT' || partes.length !== 3 || this.recusa(partes, novo)) return nega();
      if (!this.congelado) this.poe(partes, novo);
      return json(200, novo);
    }
    // visitas/<dia> só se soma: o PUT de {".sv": {"increment": 1}} vira o valor de antes + 1, e as regras conferem
    if (partes[0] === 'visitas') {
      const sv = JSON.parse(texto || 'null')?.['.sv']?.increment, novo = (this.pega(partes) || 0) + sv;
      if (m !== 'PUT' || typeof sv !== 'number' || this.recusa(partes, novo)) return nega();
      this.poe(partes, novo);
      return { status: 204 };
    }
    // a rede engasgou no bar: o pedido do evento fica pendurado, sem resposta e sem erro
    if (this.mudo && partes[0] === 'rooms') { this.segurados = (this.segurados || 0) + 1; return new Promise(() => {}); }
    // fotos/<sala>: a foto da conta, um JPEG em texto
    if (partes[0] === 'fotos') {
      if (m === 'GET') return podeLer(REGRAS, this.arvore, partes) ? json(200, this.pega(partes)) : nega();
      const v = JSON.parse(texto || 'null');
      if (m !== 'PUT' || this.recusa(partes, v)) return nega();
      this.poe(partes, v); return json(200, v);
    }
    // GET /rooms.json (a lista de todas as salas): as regras recusam, e o cenário conta a tentativa
    if (partes[0] === 'rooms' && partes.length === 1 && m === 'GET') this.listagens++;
    if (partes[0] !== 'rooms' || partes.length < 2 || (m === 'GET' && !podeLer(REGRAS, this.arvore, partes))) return nega();
    // o ETag como o Firebase: só vem se pedir, e o PUT com if-match velho leva 412 com a sala atual
    const tag = () => { const v = this.pega(partes); return v == null ? 'null_etag' : sha256(JSON.stringify(v)); };
    const comTag = (status, v) => ({ status, corpo: v,
      cabecalhos: { etag: tag(), 'access-control-allow-origin': '*', 'access-control-expose-headers': 'ETag' } });
    if (m === 'GET') {
      const r = cab['x-firebase-etag'] === 'true' ? comTag(200, structuredClone(this.pega(partes))) : json(200, structuredClone(this.pega(partes)));
      const presa = this.leituraPresa; if (presa && !this.lidasPresas++) await presa;
      return r; }
    // banco lerdo pra gravar (rede ruim no bar): a gravação fica presa até alguém soltar (segura/solta)
    if (m === 'PUT' && this.presa) { this.presas++; await this.presa; }
    if (m === 'PUT' && partes.length === 2) { const v = comoFirebase(JSON.parse(texto || 'null')) ?? null;
      if (this.noMeio?.(partes[1], v)) this.noMeio = null;
      // as regras antes do if-match: o Firebase recusa a sala fora do .validate de rooms/$room com 401
      if (this.recusa(partes, v)) return nega();
      const se = cab['if-match'];
      // o Firebase não mistura os dois: 400, e nada grava
      if (se && silencio) return json(400, { error: "Mixing 'print=silent' and if-match requests is not supported" });
      if (se && se !== tag()) return comTag(412, this.pega(partes));
      if (!this.congelado) this.poe(partes, v);
      // ?print=silent: 204 sem corpo, como o Firebase
      return silencio ? { status: 204 } : json(200, v); }
    return json(400, { error: 'o app só grava a sala inteira' });
  }

  async liga(ctx) {
    await ctx.route('https://fake-db.firebaseio.com/**', async r => {
      const rq = r.request(), res = await this.responde(rq.method(), (u => u.pathname + u.search)(new URL(rq.url())), rq.headers(), rq.postData());
      if (res.corpo === undefined) return r.fulfill({ status: res.status, headers: res.cabecalhos });
      return r.fulfill({ status: res.status, contentType: 'application/json', body: JSON.stringify(res.corpo), headers: res.cabecalhos });
    });
  }
}

module.exports = { Banco, sha256 };
