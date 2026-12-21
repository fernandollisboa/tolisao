# 6 · Ferramental: ESLint, validador de HTML, Lighthouse CI, stylelint e CI em paralelo

Protótipo numa cópia (`/tmp/claude-0/s/150358011886/scratchpad/lint-proto`), repo original intocado. Máquina local: 4 núcleos, node 22, Chrome for Testing 158 (`/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`). Versões testadas: eslint 10.17.0, @eslint/js 10.0.1, globals 17.15.0, eslint-plugin-no-unsanitized 4.1.5, html-validate 11.30.0, stylelint 18.2.0 + stylelint-config-recommended 19.1.0, @lhci/cli 0.18.0.

Depois dos consertos listados abaixo, rodei na cópia: ESLint 0 erros, html-validate 0, `prettier --check` ok, `tsc` ok, `npm run regras` ok, **playwright 225/225 cenários verdes (1m05s local)** e **servidor 89/89 (2,5 s)**.

Referência do CI de hoje (3 execuções do `tests.yml` de 21/12, por passo via `gh run view`): job `test` **77–96 s**. Desses, o `npm test` do playwright leva 54–68 s; o `npm ci` do `servidor/` 7–8 s (é o wrangler, que o teste nem usa) e os testes dele 2–3 s; o `npm ci` da raiz 2–3 s; prettier 1–2 s; tipos ≤1 s; regras 0 s; cache do playwright 3–4 s.

---

## 1. ESLint

### 1.1 Rodada larga (tudo ligado), contagem por regra

Config inicial: `@eslint/js` recommended + no-unused-vars, no-shadow, eqeqeq smart, no-implicit-globals, prefer-const, no-await-in-loop, no-promise-executor-return, require-atomic-updates, no-unsanitized (property/method), no-var e mais umas regras de bug. Globals por ambiente (browser / serviceworker / worker / node).

Total: **323**. Desses, 54 estão em `specs/.gerado/` (gerado pelo bddgen e ignorado pelo git; sai no `ignores`). Sobram **269 no código de verdade**:

| regra | n | onde | veredito |
|---|---|---|---|
| no-await-in-loop | 110 | specs 81, servidor/src 18, app.js 4, admin 3, .github 2, sw 1 | **ruído**: todos sequenciais de propósito (cron que conta subrequests, retry do PUT com etag, animação, passos de teste). Desligar |
| no-shadow | 50 | app.js 13, servidor 11, specs 26 | **ruído**: nenhum bug. O mais arriscado é `const festa` em app.js:1634/1644, que esconde a `function festa()` de app.js:5563. Desligar |
| no-unsanitized/property + method | 27 | app.js 25, mesa 1, specs/_api.cjs 1 (`import()`, falso positivo) | **portão, não bug**: ver 1.3 |
| require-atomic-updates | 21 | app.js 8, specs 9, admin 2, servidor 2 | **ruído**: é o padrão de trava `saving = true; await …; saving = false` e o cache do token. Desligar |
| no-empty | 21 | quase tudo `catch {}` | ruído: `allowEmptyCatch: true` zera |
| no-promise-executor-return | 13 | `new Promise(r => setTimeout(r, ms))` | ruído. Desligar |
| no-implicit-globals | 7 | qr.js 1 (global de propósito), sw.js 6 | qr.js: `/* exported */`. sw.js: o escopo é só dele, desligar ali |
| no-unused-vars | 5 | app.js:5204, qr.js:151, 3 em specs | **4 reais** (código morto) |
| no-var | 5 | tema.js | conserto trivial |
| no-undef | 3 | `qrSvg`/`qrMatriz` em app.js:5082, 5348 e mesa.js:8 | contrato entre arquivos: declarar nos globals |
| prefer-const | 2 | sw.js:221 (desestruturação mista) | `destructuring: 'all'` zera |
| preserve-caught-error | 1 | app.js:3601 | **real** (pequeno) |
| no-useless-escape / no-irregular-whitespace / no-prototype-builtins | 1 / 1 / 1 | specs/_banco.cjs:55, specs/passos/meus-eventos.cjs:107, tema.js:14 | o NBSP é real (ver abaixo) |

Rodada extra com mais regras (`no-loop-func`, `no-unused-expressions`, `no-useless-assignment`, `no-return-assign`, `no-sequences`, `radix`, `default-param-last`, unused args `all`): só 27 achados. Os novos são ruído (closures em loop que leem `state`, vírgula em `() => (db.close(), ok())`, `shareUrl(quem = '', pasta)`), mais `radix` em servidor/specs/passos/cobranca.cjs:106. Entrou só `radix`.

### 1.2 O que é bug real (o código está limpo; o ESLint acha pouco)

Resposta honesta: **o ESLint não achou nenhum bug que quebre a tela hoje.** O `app.js` já passa no `tsc --checkJs` e é cuidadoso. O que apareceu de verdade:

1. **app.js:3601**: `catch (e) { if (!e.notFound) throw new Error(ENGASGOU); }` joga fora o erro original (rede, 5xx, JSON). A pessoa vê "engasgou" e quem depura não tem a causa. Conserto: `new Error(ENGASGOU, { cause: e })`.
2. **specs/passos/meus-eventos.cjs:107**: tem um NBSP literal (U+00A0) dentro de `.replace(/ /g, ' ')`. Ele é invisível: um editor ou formatador que normalize espaço troca por espaço comum, e o teste passa a testar outra coisa sem ninguém ver no diff. Conserto: `/\u00a0/g`.
3. **app.js:5204**: `const traco = () => escreve('-'.repeat(COLUNAS), TINTA_CLARA);` nunca é usada (sobra do recibo em canvas, que hoje usa o `corte`). Código morto.
4. **Imports mortos nos testes**: specs/passos/conta.cjs:1 (`Given`), servidor/specs/passos/admin.cjs:3 (`ORIGEM`), servidor/specs/passos/aviso.cjs:3 (`tokDe`).
5. **Contrato implícito entre arquivos**: app.js:5082/5348 e mesa/mesa.js:8 usam `qrSvg`/`qrMatriz`, que o qr.js deixa globais. Funciona pela ordem dos `<script>`. Declarar nos globals do ESLint (e `/* exported */` no qr.js) deixa isso documentado e checado.

Menores: servidor/specs/passos/cobranca.cjs:106 (`parseInt` sem base), tema.js:14 (`BARRA.hasOwnProperty(t)` com `t` vindo do localStorage; não quebra, mas `Object.hasOwn` é o certo).

**Onde o ESLint vale de verdade:** em `specs/`, `servidor/`, `admin/`, `sw.js` e `.github/scripts`, que o `tsc` não olha (o jsconfig só inclui app.js, qr.js e mesa/mesa.js). E como portão contra o que a IA escrever daqui pra frente: variável sem uso, global vazando, innerHTML novo sem justificativa.

### 1.3 no-unsanitized (innerHTML)

Com `escape.methods` = `esc, nomeHtml, valorHtml, comSifrao, autorHtml, reais`, os 26 achados do site caem pra **23** (22 em app.js, 1 em mesa.js). O resto é `el.innerHTML = html` com `html` montado antes, e o plugin não segue a variável. Nenhum dos 23 que olhei é XSS: o que vem do banco passa por `esc()`, e ids e cores casam `/^[a-z0-9]{1,32}$/` depois do `clean()`.

Proposta: ligar a regra e pôr nos 23 lugares `// eslint-disable-next-line no-unsanitized/property -- html do app; o que vem do banco passou por esc()`, com `reportUnusedDisableDirectives: 'error'`. O ganho: **todo innerHTML novo quebra o CI até alguém escrever por que é seguro.** Custo: +24 linhas de comentário no app.js (o prettier reposiciona um deles, app.js:~4657, dentro do ternário). A alternativa melhor e maior é uma tag `` html`…` `` que escapa por padrão, com `escape.taggedTemplates: ['html']`. É refatoração de centenas de templates; fica pra depois, se quiser.

### 1.4 Consertos pra sair com 0 erros (todos aplicados e testados na cópia)

| arquivo | conserto |
|---|---|
| app.js:5204 | apaga `traco` |
| app.js:3601 | `new Error(ENGASGOU, { cause: e })` |
| app.js (22 lugares) e mesa/mesa.js:15 | comentário `eslint-disable-next-line no-unsanitized/… -- motivo`, depois `prettier --write app.js` |
| qr.js:1 | `/* exported qrMatriz, qrSvg */` |
| tema.js | `var` → `const` (e `let t`); `Object.hasOwn(BARRA, t)` |
| specs/_banco.cjs:55 | `[A-Za-z0-9+\/=]` → `[A-Za-z0-9+/=]` |
| specs/passos/meus-eventos.cjs:107 | NBSP literal → `\u00a0` |
| specs/passos/conta.cjs:1, servidor/specs/passos/admin.cjs:3, aviso.cjs:3 | tira o import morto |
| servidor/specs/passos/cobranca.cjs:106 | `parseInt(resto, 10)` |

Obs.: os consertos em `specs/` são de lint, não de cenário. Se o dono quiser "código primeiro, teste depois", dá pra pôr `specs/**` no `ignores` no primeiro PR e tirar no PR dos testes.

### 1.5 Tempo e prettier

- `npx eslint .` no repo inteiro (52 arquivos): **1,5–2,4 s** (5 rodadas: 2,45 / 2,00 / 1,94 / 1,79 / 1,47 s).
- Conflito com o prettier: **nenhum**. O ESLint 9+ tirou as regras de formatação do core, e a config só tem regra de bug, então não precisa de `eslint-config-prettier`. Conferido: depois do `prettier --write app.js`, ESLint 0 e `prettier --check` ok.

### 1.6 `eslint.config.mjs` final (0 erros depois dos consertos)

```js
// lint só de bug: estilo é do prettier. Tudo é erro (no CI, aviso ninguém lê)
import js from '@eslint/js';
import globals from 'globals';
import nounsanitized from 'eslint-plugin-no-unsanitized';

// o que monta html já escapado: chamada a eles dentro de `...` não conta como texto cru
const escapa = { escape: { methods: ['esc', 'nomeHtml', 'valorHtml', 'comSifrao', 'autorHtml', 'reais'] } };

export default [
  { ignores: ['**/node_modules/**', 'specs/.gerado/**', 'specs/.resultados/**', 'specs/.cobertura/**', 'playwright-report/**', '.lighthouseci/**', 'docs/**'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  {
    rules: {
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-empty-pattern': ['error', { allowObjectPatternsAsParameters: true }], // fixture do playwright: async ({}, use)
      eqeqeq: ['error', 'smart'],
      'prefer-const': ['error', { destructuring: 'all' }],
      'no-var': 'error',
      'no-implicit-globals': 'error',
      'no-self-compare': 'error',
      'no-template-curly-in-string': 'error',
      'no-unmodified-loop-condition': 'error',
      'no-unreachable-loop': 'error',
      'no-constructor-return': 'error',
      'array-callback-return': 'error',
      'no-throw-literal': 'error',
      'prefer-promise-reject-errors': 'error',
      radix: 'error',
    },
  },
  // o site: script comum (sem módulo), navegador
  {
    files: ['app.js', 'qr.js', 'tema.js', 'vai.js', 'admin/**/*.js', 'mesa/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
    plugins: { 'no-unsanitized': nounsanitized },
    rules: { 'no-unsanitized/property': ['error', escapa], 'no-unsanitized/method': ['error', escapa] },
  },
  // o qr.js define, o app e a plaquinha usam (o index.html e o mesa/ carregam o qr.js antes)
  { files: ['app.js', 'mesa/**/*.js'], languageOptions: { globals: { qrSvg: 'readonly', qrMatriz: 'readonly' } } },
  // o service worker tem o escopo global só dele: função solta ali não vaza pra ninguém
  { files: ['sw.js'], languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } }, rules: { 'no-implicit-globals': 'off' } },
  // a API: Worker da Cloudflare, módulo ES
  { files: ['servidor/src/**/*.js'], languageOptions: { sourceType: 'module', globals: { ...globals.worker } } },
  // ferramenta e testes em node; o page.evaluate(() => …) roda no navegador, daí os dois
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser } } },
  { files: ['**/*.mjs'], languageOptions: { sourceType: 'module', globals: { ...globals.node } } },
];
```

Desligadas de propósito (ruído medido acima): no-shadow, no-await-in-loop, require-atomic-updates, no-promise-executor-return, no-loop-func, no-sequences.

### 1.7 Bônus: tipos onde hoje não tem

- `tsc` com checkJs em `admin/admin.js` (já tem `// @ts-check`), `tema.js` e `vai.js`: **0 erros, 1,6 s**. Pôr no `include` do `jsconfig.json` é de graça.
- `servidor/src/*.js` com `lib: webworker`: só 1 erro, falso positivo de narrowing (servidor/src/index.js:442, `d.motivo`; resolve com `'motivo' in d`). Vale um jsconfig próprio em `servidor/`.
- `sw.js`: 22 erros porque `self` não tem o tipo do service worker (precisa de cast em JSDoc pra `ServiceWorkerGlobalScope`). Não vale agora.

---

## 2. Validador de HTML (html-validate)

Rodei nas 12 páginas publicadas (`git ls-files '*.html'`): index, admin, admin/privacidade, mesa, semverba, sextou, fiado, pago, quitado, c/h, c/i, c/j. **0,93–1,10 s** (3 rodadas).

Com `html-validate:recommended`: **36 erros**.

| regra | n | veredito |
|---|---|---|
| doctype-style | 12 | ruído (`<!doctype html>` minúsculo é válido). off |
| no-inline-style | 8 | ruído: a CSP tem `style-src 'unsafe-inline'`. off |
| no-implicit-button-type | 8 (index 5, admin 3) | **manter**: botão sem `type` dentro de `<form>` vira submit e recarrega a página. Hoje só os de dentro do form são submit de propósito, mas a regra pega quando alguém mover um botão pra dentro de um form. 7 `type=` |
| prefer-native-element | 4 | ruído: `<a role="button" tabindex="0">` sem href é convenção do projeto (CLAUDE.md; o `_regras.cjs` confere). off |
| no-implicit-input-type | 2 (index.html:85 `#desc`, admin.html:63 `#buscaQ`) | trivial: `type="text"`. Conferi: nenhum seletor de CSS ou JS depende de `[type=text]` |
| aria-label-misuse | 1 (index.html:68 `h2#settleHead`) | intencional: o app.js:1884 troca o aria-label pelo nome inteiro. `allowAnyNamable: true` |
| **dialog-name** | 1 (index.html:36 `#overlayBox role="dialog"`) | **real (acessibilidade)**: nenhum cartão do overlay ("Você é Fulano?", cobrar, quitar…) tem nome acessível. O leitor de tela só diz "diálogo". Conserto mínimo: `aria-label` fixo; o certo é o `overlay()` pôr `aria-labelledby` no `<h2>` de cada cartão |

Consertos (aplicados na cópia, 7 linhas no index.html e 4 no admin/index.html): `aria-label="cartão"` no #overlayBox; `type="button"` em #instalar, #waBtn, #fab, #sheetClose, #testaBtn; `type="submit"` no botão do #expenseForm, no #entraBtn e no "achar"; `type="text"` em #desc e #buscaQ. Nada disso toca o `<script>` do fim, então **o sha256 da CSP não muda**. Depois: 0 erros.

`.htmlvalidate.json` proposto:

```json
{
  "extends": ["html-validate:recommended"],
  "rules": {
    "doctype-style": "off",
    "no-inline-style": "off",
    "prefer-native-element": "off",
    "aria-label-misuse": ["error", { "allowAnyNamable": true }]
  }
}
```

Limite: ele só vê o HTML estático. O que o app.js monta com innerHTML não passa por ele, e quem cobre isso é o Lighthouse (axe) na página de evento.

---

## 3. Lighthouse CI

Servido pelo `node specs/dev.cjs --festa` (banco e API falsos; `/?evento=bailedamada` já abre com a festa cheia). Chrome for Testing 158, `--no-sandbox --headless=new`. Mobile é o padrão do Lighthouse (Moto G simulado, 4G lento); desktop com `preset: desktop`.

### 3.1 Notas medidas (mobile: 3 rodadas de 3 execuções = 9 por URL; desktop: 3 por URL)

| | perf | a11y | best pr. | SEO | FCP | LCP | TBT | CLS | peso |
|---|---|---|---|---|---|---|---|---|---|
| mobile `/` | **77–83** | 100 | 100 | 60* | 1,35 / 3,1 s (bimodal) | 4,62–4,66 s | 10–37 ms | 0,014–0,016 | 956 KB |
| mobile `/?evento=` | **82–99** | 98 | 100 | 60* | 1,5 / 3,1 s (bimodal) | 1,95 / 3,85 s | 18–112 ms | 0,006–0,009 | 932 KB |
| desktop `/` | 99 | 100 | 100 | 60* | 0,62–0,64 s | 0,88 s | 0 | 0,010 | 956 KB |
| desktop `/?evento=` | 99–100 | 98 | 100 | 60* | 0,63–0,71 s | 0,63–0,71 s | 0–28 ms | 0,004 | 932 KB |

\* SEO 60 é proposital: `<meta name="robots" content="noindex, nofollow">` (index.html:10) derruba o `is-crawlable`. O resto do SEO passa.

Variância: **na mesma máquina, sem nada mudar, a nota de performance mobile oscila 16 pontos (82↔99)**. O FCP simulado pula entre ~1,5 s e ~3,1 s de uma execução pra outra. No runner do GitHub (2 vCPU, vizinho barulhento) vai ser pior. Acessibilidade, best practices, SEO, CLS e peso deram **idênticos** nas 9 execuções.

### 3.2 O que o Lighthouse achou de verdade

1. **diva.png e diva-natal.png têm 512×512 e são mostradas a 70 px** (style.css:21 `.stain{width:70px}`). Pesam 187 KB e 236 KB. No natal o index.html:39 já pede `diva.png` e o app.js:495 troca pra `diva-natal.png`, então **as duas baixam: 423 KB dos 956 KB da página** (o `image-delivery-insight` aponta 236 KB de desperdício). É o LCP mobile de 4,6 s da página inicial. Uma versão de 192 px em WebP deve ficar na casa das dezenas de KB (estimativa, não medido).
2. `ficha-192.png` (42 KB) baixa duas vezes: `<link rel=icon>` e manifest.
3. A página de evento não tem `<main>` (`landmark-one-main`, os 2 pontos que faltam no a11y 98).
4. `app.js` tem 291 KB sem compressão. No GitHub Pages vai com gzip; o servidor local não comprime, por isso `uses-text-compression` não vale no local.

### 3.3 Tempo

- `lhci collect`, 2 URLs × 3 execuções: mobile **44,9 / 46,9 / 47,4 s**; desktop **56,2 s**.
- `lhci autorun` (sobe o servidor, coleta, confere e grava), 2 URLs × 2 execuções: **30,8 s e 30,75 s**.
- Teste de falha (asserts apertados de propósito): sai com código 1 e lista `total-byte-weight` e `categories.accessibility` com o valor esperado e o achado. O `autorun` derruba o servidor que subiu.
- No runner: **não medido**. Estimativa: 1,5–2× o local, ~45–60 s de coleta.

### 3.4 Dá pra bloquear?

- **Categoria performance: não bloqueia.** Oscila 16 pontos parada. Ou vira check que pisca, ou o limite fica tão baixo que não pega nada.
- **Bloqueiam:** a11y, best practices, auditorias de SEO uma a uma (sem `is-crawlable`) e os números determinísticos (peso por tipo, CLS, contagem de terceiros), mais TBT com margem larga. A agregação padrão do lhci (`optimistic`, a melhor das execuções) absorve o resto do ruído.
- O peso muda com a data: de 1º/nov a 6/jan baixam as duas divas. Os limites abaixo cobrem o pior caso de hoje. **Depois de trocar as divas por WebP 192 px, baixe `total-byte-weight` pra ~650 KB e `image:size` pra ~150 KB.** Aí ele vira portão de verdade contra imagem pesada.

`lighthouserc.json` proposto (passou nas 2 rodadas de `autorun` locais):

```json
{
  "ci": {
    "collect": {
      "startServerCommand": "node specs/dev.cjs --festa",
      "startServerReadyPattern": "tô lisa na máquina",
      "url": ["http://localhost:8000/", "http://localhost:8000/?evento=bailedamada"],
      "numberOfRuns": 2,
      "settings": { "chromeFlags": "--no-sandbox --headless=new" }
    },
    "assert": {
      "assertions": {
        "categories:accessibility": ["error", { "minScore": 0.95 }],
        "categories:best-practices": ["error", { "minScore": 0.95 }],
        "color-contrast": "error",
        "document-title": "error",
        "html-has-lang": "error",
        "meta-description": "error",
        "viewport-insight": "error",
        "errors-in-console": "error",
        "cumulative-layout-shift": ["error", { "maxNumericValue": 0.1 }],
        "total-blocking-time": ["error", { "maxNumericValue": 600 }],
        "total-byte-weight": ["error", { "maxNumericValue": 1150000 }],
        "resource-summary:script:size": ["error", { "maxNumericValue": 420000 }],
        "resource-summary:image:size": ["error", { "maxNumericValue": 550000 }],
        "resource-summary:font:size": ["error", { "maxNumericValue": 80000 }],
        "resource-summary:third-party:count": ["error", { "maxNumericValue": 0 }]
      }
    },
    "upload": { "target": "filesystem", "outputDir": ".lighthouseci/relatorio" }
  }
}
```

(`viewport` foi trocado por `viewport-insight` no Lighthouse novo; o lhci avisa. `third-party:count = 0` vale porque o `_serve.cjs` tira o Cloudflare Analytics: pega script de terceiro que entrar.)

Dependência: o `@lhci/cli` **dobra o node_modules** (127 MB → 254 MB). Medi `npm ci`: com cache quente, 2,1 s sem lhci e 4,9 s com; com cache frio, 2,8 s sem e 7,1 s com. Botar ele no `package.json` da raiz deixa mais lento todo job que roda `npm ci`, inclusive o do playwright. Proposta: o job `lighthouse` roda `npx --yes @lhci/cli@0.18.0 autorun`, com versão fixada no YAML. O dependabot não vê; se quiser que veja, um `package.json` só dele numa pasta que o `pages.yml` não publica, mais uma entrada no `dependabot.yml`. ESLint, html-validate e stylelint juntos não mudam o tempo do `npm ci` (2,1 s contra os 2,2 s de antes).

---

## 4. Outros lints baratos

| ferramenta | tempo | achados | recomendação |
|---|---|---|---|
| **stylelint** (`stylelint-config-recommended`, só regra de erro) | 1,32–1,49 s | 100: 82 `no-descending-specificity` (ruído em CSS com cascata intencional, off) + **18 `no-duplicate-selectors`** | ligar sem `no-descending-specificity`. Os 18 são CSS remendado com declarações mortas: style.css:392 `#fab svg{width:24px}` perde pra style.css:686 `{width:28px}`; style.css:67 `.stain.pousou{cursor:default}` perde pra :68 `{cursor:grab}`; `#mineRows .row.sub .v` está em 408, 473 e 517; `#fab` em 685 e 690; `#itemsHead` em 165 e 170. Juntar os 18 é mexer na cascata, e pelo CLAUDE.md isso pede preview. Ou junta no mesmo PR, com preview, ou entra com a regra desligada e uma issue |
| **links internos** (`specs/_links.cjs`, protótipo de ~25 linhas: todo `href`/`src`/`og:image` local de todo `.html` aponta pra arquivo que existe, e `#id` pra id que existe) | **0,04 s** | 0 hoje. Testado quebrando `og/` no pago/index.html: pegou | virar uma regra do `_regras.cjs`, não um script novo |
| `node --check` | já existe | — | estender pra `sw.js tema.js vai.js admin/admin.js` (custa ms), ou largar: o ESLint já faz parse de tudo |
| **prettier fora do escopo de hoje** | `--check` atual 1,7 s | já seguem o estilo: tema.js, vai.js, admin/admin.js, servidor/src/index.js, vapid.js, visitas.js. Mudam: sw.js (408 linhas de diff), servidor/src/digital.js (3), .github/scripts/regras.mjs (13), analytics.mjs (3) | **incluir** sw.js, tema.js, vai.js, admin/admin.js, servidor/src, .github/scripts (um commit de formatação no `.git-blame-ignore-revs`; o byte novo do sw.js só faz o navegador reinstalar o SW, não é mudança de estratégia, então o `CACHE` fica). **Não incluir:** style.css (4.890 linhas de diff, explode o CSS compacto), **index.html (336 linhas: reescreve o `<script>` inline e quebra o sha256 da CSP)**, specs/*.cjs (5.309 linhas; deixar pro PR dos testes) |
| tsc em admin.js/tema.js/vai.js | 1,6 s | 0 | incluir (1.7) |

---

## 5. CI em paralelo sem ficar mais lento

### 5.1 Desenho

- **lint**: npm ci, audit, node --check, prettier, eslint, tsc, regras (+ links), html-validate, stylelint. Estimativa ~20–30 s (setup ~5 s + npm ci 2–3 s + soma das ferramentas ≈ 8 s medido local). Não medido no runner.
- **servidor**: npm ci (7–8 s, wrangler) + testes (2–3 s), medido no CI de hoje. ~15–20 s.
- **e2e**: o playwright de hoje sem os passos de lint e servidor. Hoje 77–96 s; tirando ~10–13 s de servidor e lint, ~65–85 s.
- **lighthouse**: ~45–75 s, estimado (local 31 s × 1,5–2 + setup). Não medido no runner. Usa o Chrome que vem na imagem `ubuntu-latest` (o lhci acha sozinho, não verificado aqui), sem baixar o chromium do playwright.
- **test**: agregador com `needs:` nos quatro. **Mantém o nome `test`, o check que a `main` exige.**

Caminho crítico = max(e2e, lighthouse) + ~5 s do agregador. **Esperado igual ou ~10 s mais rápido que hoje.** Se o lighthouse passar o e2e no runner, `numberOfRuns: 1` (os asserts que bloqueiam são quase todos determinísticos).

Cuidado com o agregador: job com `needs` cujo dependente falhou fica **skipped**, e check skipped conta como **sucesso** na proteção de branch. Por isso o `if: always()` e a conferência explícita do `result` de cada um.

### 5.2 `.github/workflows/tests.yml` proposto

```yaml
name: Testes
on:
  pull_request:
    branches: [main]
  # também roda direto na main: é o único jeito do cache do playwright sobreviver (ele fica preso à branch que o
  # salvou e toda PR aqui apaga a própria branch no merge)
  push:
    branches: [main]
permissions:
  contents: read
concurrency:
  group: testes-${{ github.ref }}
  cancel-in-progress: true
jobs:
  # lint: tudo que lê arquivo e não abre navegador. Segundos.
  lint:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      # só olha ferramenta (o site não tem dependência): avisa, mas não trava o deploy
      - run: npm audit --audit-level=high || echo "::warning::npm audit achou falha grave numa ferramenta de teste"
      - run: npm run confere

  # a API (servidor/) tem o package.json dela: cucumber (testa) e wrangler (sobe)
  servidor:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    defaults:
      run:
        working-directory: servidor
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: servidor/package-lock.json
      - run: npm ci
      - run: npm test

  # os cenários do site: o job mais lento, sozinho
  e2e:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: echo "PW_VERSION=$(node -p "require('@playwright/test/package.json').version")" >> "$GITHUB_ENV"
      - uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 # v6.1.0
        id: pw-cache
        with:
          path: ~/.cache/ms-playwright
          key: playwright-${{ runner.os }}-${{ env.PW_VERSION }}
      - if: steps.pw-cache.outputs.cache-hit != 'true'
        run: npx playwright install --with-deps chromium
      - if: steps.pw-cache.outputs.cache-hit == 'true'
        run: |
          if ldd ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell | grep 'not found'; then
            npx playwright install-deps chromium
          fi
      - run: npm test

  # acessibilidade, boas práticas e peso da página, no Chrome que já vem no runner. A nota de performance não
  # entra (varia 16 pontos parada): só o que é determinístico, ver lighthouserc.json
  lighthouse:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version: 24
      # o lhci não fica no package.json: dobraria o npm ci de todo job. Versão fixa aqui
      - run: npx --yes @lhci/cli@0.18.0 autorun
      - if: failure()
        uses: actions/upload-artifact@v4 # fixar o SHA como os outros
        with:
          name: lighthouse
          path: .lighthouseci/relatorio

  # o check que a main exige se chama `test`: ele só passa se os quatro passaram. O always() é obrigatório:
  # sem ele, um job de cima falhando deixa este "skipped", e skipped conta como verde na proteção da branch
  test:
    if: always()
    needs: [lint, servidor, e2e, lighthouse]
    runs-on: ubuntu-latest
    timeout-minutes: 2
    steps:
      - run: echo '${{ toJSON(needs) }}' | jq -e 'all(.[]; .result == "success")'
```

### 5.3 `package.json` proposto (scripts e devDependencies)

```json
"scripts": {
  "dev": "node specs/dev.cjs",
  "test": "bddgen -c specs/playwright.config.cjs && playwright test -c specs/playwright.config.cjs",
  "relatorio": "HTML=1 npm test",
  "cobertura": "node specs/_cobertura.cjs",
  "types": "tsc -p jsconfig.json",
  "regras": "node specs/_regras.cjs",
  "lint": "eslint . && html-validate \"*.html\" \"{admin,c,fiado,mesa,pago,quitado,semverba,sextou}/**/*.html\" && stylelint style.css",
  "formata": "prettier --write app.js qr.js mesa/mesa.js sw.js tema.js vai.js admin/admin.js servidor/src .github/scripts",
  "confere": "node --check app.js && node --check qr.js && prettier --check app.js qr.js mesa/mesa.js sw.js tema.js vai.js admin/admin.js servidor/src .github/scripts && npm run lint && npm run types && npm run regras",
  "qualidade": "npm run confere && npm test && npm --prefix servidor test",
  "lighthouse": "npx --yes @lhci/cli@0.18.0 autorun",
  "preview": "node specs/preview.cjs",
  "contraste": "node specs/contraste.cjs",
  "video": "node specs/video.cjs",
  "readme": "node specs/readme.cjs"
},
"devDependencies": {
  "@cucumber/pretty-formatter": "^4.0.2",
  "@eslint/js": "^10.0.1",
  "@playwright/test": "^1.63.0",
  "eslint": "^10.17.0",
  "eslint-plugin-no-unsanitized": "^4.1.5",
  "globals": "^17.15.0",
  "html-validate": "^11.30.0",
  "jsqr": "^1.4.0",
  "playwright-bdd": "^9.2.1",
  "prettier": "^3.9.9",
  "stylelint": "^18.2.0",
  "stylelint-config-recommended": "^19.1.0",
  "typescript": "^7.0.2"
}
```

Mais `.stylelintrc.json`:

```json
{ "extends": "stylelint-config-recommended", "rules": { "no-descending-specificity": null } }
```

Notas:
- Hoje o `npm run qualidade` **não roda os testes do `servidor/`**, mas o CI roda. O CLAUDE.md diz que os dois são "o mesmo"; a proposta acima corrige isso. A glob do `lint:html` não foi medida nesse formato: medi com a lista do `git ls-files`.
- `npm run lighthouse` local precisa de `CHROME_PATH=/caminho/do/chrome`, ou de um chrome no PATH.
- Se for mexer em CLAUDE.md, CONTRIBUTING.md e jsconfig: atualizar a seção de comandos (`lint`, `confere`, `lighthouse`) e o `include` do jsconfig (admin/admin.js, tema.js, vai.js).

### 5.4 Tempo esperado por job

| job | estimativa | base |
|---|---|---|
| lint | ~20–30 s | local: eslint 1,5–2,4 + html-validate ~1 + stylelint ~1,4 + prettier 1,7 + tsc 1,3 + regras/links <0,1 s; npm ci 2,1 s com cache; setup do CI de hoje ~5 s |
| servidor | ~15–20 s | CI de hoje: npm ci 7–8 s + test 2–3 s + setup |
| e2e | ~65–85 s | CI de hoje 77–96 s menos ~10–13 s (servidor + lint) |
| lighthouse | ~45–75 s (não medido no runner) | local 31 s, autorun 2×2 |
| test (agregador) | ~3–5 s depois do último | — |
| **total (relógio)** | **≈ max(e2e, lighthouse) + 5 s ≈ hoje ou um pouco menos** | |

---

## Arquivos no scratchpad

- Protótipo com tudo aplicado: `/tmp/claude-0/s/150358011886/scratchpad/lint-proto/` (`eslint.config.mjs`, `.htmlvalidate.json`, `.stylelintrc.json`, `lighthouserc.json`, `specs/_links.cjs`, consertos no app.js, tema.js, qr.js, index.html, admin/index.html e specs). Os originais dos arquivos mexidos estão em `/tmp/claude-0/s/150358011886/scratchpad/orig/`.
- Saídas brutas: `/tmp/claude-0/s/150358011886/scratchpad/eslint1.json` (rodada larga), `/tmp/claude-0/s/150358011886/scratchpad/extra.json` (regras extras), `/tmp/claude-0/s/150358011886/scratchpad/hv1.json` (html-validate), `/tmp/claude-0/s/150358011886/scratchpad/lh/{mobile1,mobile2,mobile3,desk1}/` (relatórios do Lighthouse, html e json).
- Nenhum servidor ficou de pé: o `dev.cjs` da porta 8123 foi parado na mão, e os do `lhci autorun` o próprio lhci derrubou.
