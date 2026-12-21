const { test: base, createBdd, defineParameterType } = require('playwright-bdd');
const { expect } = require('@playwright/test');
const servir = require('../_serve.cjs');
const { Banco } = require('../_banco.cjs');
const { Api, celularComAviso } = require('../_api.cjs');
const cobertura = require('../_cobertura.cjs');

defineParameterType({ name: 'num', regexp: /\d+(?:\.\d{3})*(?:,\d+)?/, transformer: s => Number(s.replace(/\./g, '').replace(',', '.')) });
// {gente} é só lista de nomes ("Ana, Bia e Caio"): nome começa com maiúscula. Assim "12 pessoas" ou "R$ 10"
// viram passo indefinido, em vez de cair aqui calados como uma pessoa com esse nome
defineParameterType({ name: 'gente', regexp: /[A-ZÀ-Ý][A-Za-zÀ-ÿ]*(?:(?:, | e )[A-ZÀ-Ý][A-Za-zÀ-ÿ]*)*/, useForSnippets: false, transformer: s => s.split(/\s*,\s*|\s+e\s+/).filter(Boolean) });

// o relógio dos testes: toda aba nasce nessa hora, em São Paulo, e o tempo anda dali
const AGORA = Date.parse('2026-03-10T15:00:00-03:00');

const idDe = nome => nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

class Mundo {
  constructor(browser, base) {
    this.browser = browser; this.base = base; this.banco = new Banco(); this.api = new Api(); this.api.origens = base; this.celularComAviso = false; this.aparelho = [];
    this.evento = null; this.sala = ''; this.p = null; this.nota = {};
    this.erros = []; this.dialogos = []; this.contextos = []; this.antes = null;
  }
  get link() { return `${this.base}/?evento=${this.evento.name}`; }
  pessoa(nome) { const eu = this.evento.people.find(x => x.name === nome); if (!eu) throw new Error(`${nome} não está no evento`); return eu; }
  criaEvento(dados) { this.evento = dados; this.sala = this.banco.sala(dados); return dados; }

  async abre({ quem, toque = false, semEvento = false, link = '' } = {}) {
    const ctx = await this.browser.newContext({ acceptDownloads: true, hasTouch: toque, isMobile: toque, timezoneId: 'America/Sao_Paulo' });
    await ctx.clock.setSystemTime(AGORA);
    this.contextos.push(ctx);
    await this.banco.liga(ctx);
    await this.api.liga(ctx);
    if (this.celularComAviso) await ctx.addInitScript(celularComAviso);
    // a bolinha no ícone do app instalado: o número fica em window.__bolinha (0 quando some)
    if (this.celularComBolinha) await ctx.addInitScript(() => {
      navigator.setAppBadge = async n => { window.__bolinha = n; };
      navigator.clearAppBadge = async () => { window.__bolinha = 0; };
    });
    for (const f of this.aparelho) await ctx.addInitScript(f); // o jeito do aparelho (iPhone, convite de instalar): depois do celularComAviso, pra poder desfazer ele
    await ctx.addInitScript(() => {
      const w = window;
      w.open = u => { w.__aberto = u; return null; };
      // a CSP do index.html barrou alguma coisa do próprio site: vira erro do cenário.
      // microtask e não setTimeout: o relógio é falso e o timer nunca disparava
      document.addEventListener('securitypolicyviolation', e => queueMicrotask(() => { throw new Error(`CSP barrou ${e.violatedDirective}: ${e.blockedURI || 'inline'} (mexeu no <script> do fim? recalcule o sha256)`); }));
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { w.__copiado = t; } } });
      // animação CSS termina na hora: o playwright não clica em nada que ainda se mexe, e cada
      // entrada (a nota subindo, o pix descendo, o aperto dos itens) custava de 0,4 a 1,5s de
      // espera por clique. As classes entram nas mesmas horas e o animationend dispara igual, só
      // que já no quadro final. A transição também: o max-height do pix, o translate dos itens, e
      // o playwright esperava cada uma parar (rodada 11% mais curta). O transitionend aí não dispara:
      // quem depende dele (a ficha) tem relógio de reserva. Animação se confere no vídeo, não aqui
      addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'),
        { textContent: '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important}' })));
    });
    // o que o aparelho já tinha guardado antes desta visita (só na primeira carga da aba)
    if (this.antes) await ctx.addInitScript(antes => { if (sessionStorage.getItem('__antes')) return; sessionStorage.setItem('__antes', '1');
      for (const [k, v] of Object.entries(antes)) localStorage.setItem(k, v); }, this.antes);
    const p = await ctx.newPage(); this.p = p; await cobertura.liga(p);
    if (this.naPagina) await this.naPagina(ctx, p); // o que precisa da aba antes de ela abrir o site (a digital)
    p.on('pageerror', e => this.erros.push(e.message));
    p.on('dialog', d => { this.dialogos.push(d.message()); d.accept(); });
    await p.goto(semEvento ? this.base + '/' : link || this.link);
    if (quem) await this.souEu(quem);
    return p;
  }

  // quem ainda não é ninguém toca no nome; quem já é alguém troca no menu
  async souEu(quem) {
    const p = this.p;
    // quem chega sem ser ninguém escolhe no topo da nota
    const chegada = p.locator('#chegada [data-chegou]', { hasText: new RegExp(`^${quem}$`) });
    await p.waitForSelector('#whoBtn, #chegada [data-chegou]'); // os dois saem do mesmo render: espera a nota desenhar
    if (!(await p.locator('#whoBtn').count()) && (await chegada.count())) return chegada.click();
    await p.click('#whoBtn'); await p.waitForSelector('#whoSel, #overlayBox [data-sou]');
    if (await p.locator('#whoSel').count()) await p.selectOption('#whoSel', { label: quem });
    else await p.locator('#overlayBox [data-sou]', { hasText: new RegExp(`^${quem}$`) }).click();
  }

  async fechaCartao() { await this.p.click('#overlay', { position: { x: 5, y: 5 } }); await this.p.waitForSelector('#overlay', { state: 'hidden' }); }
  linhas(sel) { return this.p.$eval(sel, e => e.innerText.split('\n').map(l => l.trim()).filter(Boolean)); }

  async fecha() {
    await cobertura.guarda(this.contextos);
    for (const c of this.contextos) await c.close().catch(() => {});
    expect(this.erros, 'erros na página').toEqual([]);
    expect(this.dialogos, 'diálogos nativos').toEqual([]);
    expect(this.banco.listagens, 'tentativas de listar eventos').toBe(0);
  }
}

const test = base.extend({
  servidor: [async ({}, use) => { const { srv, porta } = await servir(); await use(`http://localhost:${porta}`); srv.close(); }, { scope: 'worker' }],
  mundo: async ({ browser, servidor }, use) => { const m = new Mundo(browser, servidor); await use(m); await m.fecha(); },
});

// lê um QR como a câmera leria: a imagem (data: URL) vira pixels na página e o jsQR decifra aqui fora.
// Imagem grande (a comanda tem 1440 de largura) desce por um inteiro até uns 400px: o módulo do QR continua
// com pixel inteiro, e o que atravessa do navegador pra cá cai de 15 MB pra 1 MB
const jsQR = require('jsqr');
const leQr = async (p, src) => {
  const { w, h, b64 } = await p.evaluate(async src => {
    const img = new Image(); img.src = src; await img.decode();
    const nw = img.naturalWidth || 400, nh = img.naturalHeight || 400, k = Math.max(1, Math.floor(nw / 360));
    const c = document.createElement('canvas'), w = (c.width = Math.round(nw / k)), h = (c.height = Math.round(nh / k)), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data; let s = '';
    for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192));
    return { w, h, b64: btoa(s) };
  }, src);
  return jsQR(new Uint8ClampedArray(Buffer.from(b64, 'base64')), w, h)?.data ?? null;
};

// um sync inteiro: ele reescreve o #status no fim mesmo quando o texto é igual, e é assim que se sabe que passou
const sincroniza = p => p.evaluate(() => new Promise(ok => {
  const o = new MutationObserver(() => { o.disconnect(); ok(); });
  o.observe(document.querySelector('#status'), { childList: true });
  document.dispatchEvent(new Event('visibilitychange')); }));

module.exports = { test, expect, idDe, AGORA, leQr, sincroniza, ...createBdd(test) };
