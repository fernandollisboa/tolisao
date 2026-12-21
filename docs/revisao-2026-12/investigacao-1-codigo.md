# Revisão 1: qualidade e estrutura do código (app.js, qr.js, tema.js, vai.js, mesa/mesa.js, admin/admin.js, e sw.js/servidor onde duplicam)

Só leitura: nada no repo mudou. Base: `main` em 8bb0cf4 (21/12/2026).

## Como conferi

- `npm ci`, depois `npm run types` (limpo, 0,8 s), `npm run regras` (tudo ✓) e `npm test`: **225 cenários, 1639 passos, tudo verde, 1 min 29 s**.
- `tsc` com flags a mais, só pra medir: `--noUnusedLocals` acha **1** variável sem uso; `--strictNullChecks` dá **198** erros; `--noImplicitAny` dá **405**; `admin/admin.js` com checkJs dá 0 erros; `tema.js` dá 1.
- `prettier --check` nos 7 arquivos JS do site: só o `sw.js` falha (ele não está no `formata`/`qualidade`).
- Provas em node e playwright, no scratchpad (fora do repo):
  - `canon.cjs` roda o `clean/merge/canon` de verdade do app.js num `vm`.
  - `prova/puts.cjs` sobe o `_serve.cjs` com o `Banco` falso, uma vez como os testes usam e outra imitando o Firebase, e conta os PUTs.
- Dinheiro: testei `(c/100).toFixed(2)` e o vaivém reais↔centavos pra todo centavo de 0 a 99.999.999 (de 7 em 7): **0 erros**.

---

## O que está BOM e não deve mudar

1. **O `clean()` como funil único** (app.js:301-366). Tudo que vem do banco ou do cache passa por ele, inclusive na ida (`apiPut`, l.565). O `_regras.cjs` confere o `clean()` contra o `.validate` do banco lendo os dois arquivos. Pra um "banco hostil" é o desenho certo.
2. **Concorrência otimista com ETag + `if-match`** e até 3 tentativas (l.596-610). O `deNovo` junta pedidos de sync no meio de outro. É simples e funciona.
3. **Dinheiro em centavo inteiro**, com `centavos()`, `reais()`, `comSifrao()` e `valorHtml()` como única porta (l.649-671). Medi e a formatação é exata. O centavo que sobra é determinístico (`sharesDoPagante` / `sharesGirando`), e o `semMigalha` sempre fecha a soma em zero.
4. **O `ls`, o `gaveta()` e o `mexe()`** (l.92-132): localStorage que não quebra em aba anônima nem cheio. A migração só apaga a chave velha depois de gravar a nova (l.141-189), como manda a regra do tok.
5. **`noBanco()` com prazo** (l.543-547). Os formatadores `Intl` são criados uma vez só (l.2349-2366): tem comentário dizendo que travava, e é verdade.
6. **Diff barato do DOM com `dataset.k`** (cabeçalho, chegada, linha do pix, `sharesBox`). Sem framework, é o jeito certo de não refazer o que não mudou.
7. **Cliques por delegação** (`CLIQUES` + um listener no document, l.4840-4869). Sobrevive ao `innerHTML` do render.
8. **Os sorteios usam `crypto`** (`sorteia`, l.73). O viés do `% 36` custa 31,01 bits contra 31,02 num código de 6: **não mexer**.
9. **Pouco código morto.** O `--noUnusedLocals` achou só o `traco` (app.js:5204). O `@ts-check` com JSDoc pega bastante coisa pelo custo que tem.
10. **Teste bom e rápido pra um app desse tamanho**: 225 cenários em 1,5 min. Também tem o `_regras.cjs`, que confere invariantes lidas em arquivo (CSP, regras do banco, sumário).
11. **qr.js, mesa.js e vai.js:** pequenos, corretos, e o qr.js já é o padrão de "script comum sem build" que eu proponho repetir abaixo.

---

## Achados, do mais grave pro menos

Severidade: alta, média ou baixa. Esforço: P (horas), M (um dia), G (dias).

### 1. Cada aparelho com o evento aberto regrava a sala inteira a cada 6 s. **Média · P · confirmado**

- **Onde:** app.js:600-601, no `sync()`:
  ```js
  const merged = renomeia(merge(state, remote), remote);
  const changed = canon(merged) !== canon(remote);
  ```
- **O que acontece:**
  - O `clean()` e o `merge()` sempre devolvem `deleted: []` e `gone: []`.
  - O Firebase Realtime Database **não guarda array vazio** (vira `null` e some do JSON). Então o `remote` de um evento sem nada apagado nem editado não tem essas chaves.
  - `canon(merged) !== canon(remote)` dá `true` pra sempre, e todo poll faz um `PUT` da sala inteira.
  - Esse PUT também devolve a sala no corpo da resposta, porque não usa `?print=silent`. Então cada poll baixa a sala duas vezes.
- **Prova:**
  - `canon.cjs`, com as funções reais: `changed? true`. A diferença é só `"deleted":[]` e `"gone":[]`.
  - `prova/puts.cjs`, 19 s com a página parada: **0 PUT** com o banco dos testes e **3 PUT** com um banco que joga fora array vazio, como o Firebase.
- **Por que os testes não pegam:** o `specs/_banco.cjs:66-70` guarda o JSON como veio, com os arrays vazios.
- **O efeito:**
  - Banda e bateria: um GET, um PUT e o eco do PUT a cada 6 s, por aparelho com a aba visível.
  - Escrita contínua no banco por nada.
  - O ETag não muda (o conteúdo é igual), então não gera 412 em cascata. Por isso ninguém notou.
- **Recomendação:**
  1. O `canon` ignora array vazio: no replacer, `Array.isArray(v) && !v.length ? undefined : …`.
  2. `?print=silent` no PUT do `apiPut` (já é usado nas visitas, l.225).
  3. O `_banco.cjs` imita o Firebase (tira array e objeto vazios e `null` ao gravar), e um cenário confere que o app parado não grava.
- **Não confirmado em produção:** não toquei no Firebase de verdade, porque criar evento vai pro ar. Dá pra conferir em 1 minuto no DevTools → Network com um evento qualquer aberto.

### 2. `await sync()` não espera quando já tem sync rodando, e a proteção contra pagamento em dobro pula. **Média · P/M · confirmado por leitura**

- **Onde:** app.js:582-590:
  ```js
  async function sync() {
    if (!groupId) return;
    if (saving) { deNovo = true; return; }
  ```
- **Quem depende disso:**
  - O `quita()`, na l.4746: *"a nota pode estar velha… Baixa o banco e grava só o que ainda falta, senão o pagamento entra duas vezes e a dívida vira ao contrário"*.
  - O anotar, na l.4535, onde o `Promise.race([sync(), 1500ms])` confere o `jaAnotado`.
- **O problema:** com um poll em andamento (o sync leva 100-500 ms a cada 6 s, então uns 2-8% das vezes), o `await sync()` volta na hora. A conta usa o `state` velho, justo o caso que o comentário quer evitar.
- **Recomendação:** guardar a promessa do sync em andamento (`let rodando = null`) e criar um `syncFresco()`. Ele espera o atual, roda outro e só então resolve. `quita()` e o anotar usam o fresco.
- **Cenário possível:** o `_banco.cjs` já tem o `segura()`/`solta()` pra segurar PUT. Segurar um GET do poll e tocar "quitei" mostra o furo.

### 3. O Natal como padrão vence em 7/1/2027 e não volta. **Média · P · confirmado**

- **Onde:** app.js:58 e tema.js:6:
  ```js
  const NATAL = [new Date(2026, 10, 1), new Date(2027, 0, 7)];
  ```
- **O problema:** o comentário (l.53-56) e o CLAUDE.md descrevem uma regra anual ("de 1º de novembro até o dia de Reis"). A implementação vale uma vez só. Em novembro de 2027 o natal não liga sozinho, e ninguém vai perceber, porque não dá erro. Os dois arquivos precisam ser lembrados juntos.
- **Recomendação:** calcular pelo mês e dia de hoje, com `m === 10 || m === 11 || (m === 0 && dia < 7)`, num lugar só (ver o achado 5).

### 4. A conta do acerto está escrita três vezes, e as três já divergem. **Média · M · confirmado**

| regra | app.js | sw.js | servidor/src/index.js |
|---|---|---|---|
| saldos | `balances`+`soma`+`shareOf` (l.739-774) | `acerto` (l.169-191) | `saldos` (l.212-229) |
| partes / centavo | `shares` (l.677) | `partesDe` (l.147) | `partesDe` (l.235) |
| migalha | `semMigalha`, `MIGALHA` (l.29, 750) | `semMigalha` com `2` literal (l.156) | `semMigalha`, `MIGALHA` (l.245, 257) |
| quem paga quem | `settlements` (l.776) | dentro do `acerto` | `acerto` (l.263) |
| mêsversário | `aniversario` (l.4916, **fuso do aparelho**) | `ultimoNiver`, `diaBR` (l.52-62, **BRT fixo**) | `ultimoNiver`, `diaBR` (l.291-317, **BRT fixo**) |

- **Divergências reais que achei:**
  - **Gente que conta.** O app exige `okId` e nome não vazio (`clean`, l.303-305). O sw.js exige só `okId`. O servidor aceita qualquer `typeof id === 'string'` (l.214-216).
  - **Gasto que conta.** O app descarta o gasto inteiro se um id do `among` é inválido ou se passa de `RACHA_MAX` (l.309-317). O sw.js e o servidor só ignoram esses ids e contam o resto.
  - **Fuso.** O app conta o mêsversário no relógio local. O push e o cron contam em Brasília. Fora do Brasil, a cobrança do zap e o aviso podem dizer idades diferentes.
  - **Ordem de chave (detalhe).** O app soma num objeto, o sw.js e o servidor num `Map`. Um id só de dígitos (chance de uns 3e-5 por pessoa) vai pro começo da ordem do objeto. Isso muda o desempate do `semMigalha` e do `settlements`.
  - O banco valida id, então hoje as duas primeiras só aparecem com dado antigo ou gravado à mão. Mas é exatamente o "banco hostil" que o CLAUDE.md manda supor.
- **Sem teste:**
  - O caminho do push no sw.js (`novidade`, `acerto`, `ultimoNiver`) não tem cenário. O próprio `aviso.feature:7` diz que não dá pra testar.
  - Nenhum teste confere que as três contas dão o mesmo resultado.
- **Recomendação (escolher uma):**
  - (a) **Barata (P):** um teste em node que dá as mesmas salas, de propósito tortas, às três implementações e confere o mesmo acerto.
    - A do app sai por `vm` recortando o trecho, como fiz no `canon.cjs`.
    - A do sw.js sai por `vm`, como o `specs/passos/sw.cjs` já faz.
    - A do servidor sai por `import`.
  - (b) **Estrutural (M):** um `conta.js` em script comum, como o `qr.js`, com `clean`, `merge`, `canon`, `balances`, `semMigalha`, `settlements`, `shares*`, `ultimoNiver`, `MIGALHA` e um pedaço final `globalThis.TolisaConta = {…}`.
    - O `index.html` carrega ele antes do `app.js`, o `sw.js` faz `importScripts('conta.js')` e o Worker faz `import '../../conta.js'` (o wrangler empacota com esbuild).
    - Custos: o `servidor.yml` precisa olhar o `conta.js` também (`paths`). O `?v=` do sed já cobre o novo `<script>`. O `_cobertura.cjs` passa a medir dois arquivos.
    - Ganho extra: a conta vira testável em node puro, em milissegundos, sem chromium.

### 5. Outras constantes espelhadas ("mudou aqui, mude lá"). **Baixa · P · confirmado**

- **A lista:**
  - `NATAL`, `BARRA`, `ESCUROS`: app.js:58, 489, 487 e tema.js:6-7, 15.
  - `MIGALHA`: app.js:29, sw.js:156 (literal), servidor index.js:257.
  - Os 7 dias de evento parado: `PARADO_DIAS` (app.js:35, em dias de calendário), `PARADO_MS` (sw.js:47, em ms) e o servidor.
  - `JANELA_MS`: sw.js:46 e servidor index.js:33.
  - A URL da `API`: app.js:21, admin/admin.js:6 e a CSP do index.html:7 (o `_regras` confere só a CSP).
  - O IndexedDB `'tolisa'` v1 com o store `'avisos'`: app.js:1489 e sw.js:64 (o `avisosDb` e o `avisos` são o mesmo código).
  - `sha()`: app.js:79 e admin.js:16. Tirar acento: app.js:3187 (`buscaNome`) e admin.js:15 (`norm`).
- **Recomendação:**
  - O `tema.js` vira a fonte do tema: ele já roda antes e pode deixar `window.TOLISA_TEMA = { NATAL, BARRA, ESCUROS }` pro app.js ler. Custo zero de build.
  - Pro resto, uma regra nova no `_regras.cjs`, "os espelhos batem": regex nos arquivos conferindo que os valores são iguais. É o mesmo estilo das regras que já existem.

### 6. O render roda inteiro a cada poll, mesmo sem mudança. **Baixa/média · M · confirmado**

- **Onde:** app.js:599-600 (`render()`, `cacheSave()` e `avisaPagos()` sem condição).
- **O que acontece:**
  - O render refaz por `innerHTML` o `#mineRows` (l.2063), o `#settle` (l.2347), o `#expenses` (l.2373) e o `<select>` de quem pagou (l.2219).
  - Também regrava o snapshot inteiro no localStorage.
- **O custo:**
  - Não é de CPU: com eventos de tamanho real são poucos ms.
  - É de **complexidade**. Boa parte dos remendos existe só pra sobreviver a esse re-render: o `animation-delay` negativo "retoma de onde estava" (l.2006, 2013, 2101, 1010), o `dataset.k`, o `renomes` (l.570) e a casinha do "+ pessoa" que se protege (l.2229).
  - **Suspeita, não confirmei:** perder a seleção de texto e o foco a cada 6 s, e o `<select>` refeito com o anotar aberto.
- **Recomendação:** no sync, só renderizar e gravar o cache se `canon(merged) !== canon(stateAntes)`.
- **Cuidado:** o render também anda a fila de animação e as horas ("agora", "há 3 min"). Precisa de um render "de relógio" mais leve, ou de aceitar que esses textos mudem só quando algo muda. Por isso é M e não P.

### 7. Duplicações menores dentro do app.js. **Baixa · P**

- `noBanco()` (l.543) e `postaApi()` (l.1520) são o mesmo AbortController com prazo. Vira um `comPrazo(url, op)`.
- Os 5 blocos que leem flag do link com `?x` / `?x=0` (l.210-219, 442-456, 4048-4051): um `flagDoLink(param, campo)`.
- SVGs repetidos entre o index.html e o app.js: o instalar (`BAIXAR_SVG`, l.1067), o zap (`CHAMA_SVG`, l.1070) e o lápis (`LAPIS_SVG`, l.1072).
- `[72, 64, 79]` duas vezes (l.860, 864).
- Os textos (`SIGNOFF*`, `COBRANCAS`, `PERDOES`, umas 200 linhas) moram dentro da região "pix" (l.1314-1450). Isso é só organização: o sumário mente um pouco.

### 8. Ferramental: furos baratos. **Baixa · P · confirmado**

- **`admin/admin.js`** tem `// @ts-check` mas **não está no `jsconfig.json`** (`include` só tem app, qr e mesa). Também não está no `prettier --check` da `qualidade`. Hoje passa nos dois, então incluir custa zero.
- **`tema.js`** fica fora dos tipos (dá 1 erro bobo, l.19, índice de string) e fora do prettier.
- **`sw.js`** está fora do prettier e **falha** nele.
- **`noUnusedLocals: true`** no jsconfig custa 1 linha (`traco`, app.js:5204) e passa a pegar código morto sozinho. Faz sentido num IIFE de 6 mil linhas.
- **Não recomendo `strict`:**
  - São 603 erros, e o `$` devolve `any` (l.67), então quase todo acesso ao DOM fica sem tipo de qualquer jeito.
  - O ganho não paga.
  - Se um dia valer, ligar o `strictNullChecks` só no futuro `conta.js`.

### 9. A lista de eventos pode ficar velha pra sempre. **Baixa · P · confirmado por leitura**

- **Onde:** app.js:3869-3878, no `atualizaDatas()`.
- **O problema:**
  - Ele grava `changedAt = v` antes de baixar a sala.
  - Se o segundo fetch falhar (rede ruim), o `at` do evento já é `v`. O `v > e.at` nunca mais é verdade, e o snapshot (e o saldo da lista) fica velho até abrir o evento.
- **Recomendação:** gravar o `changedAt` junto com o merge do snapshot, no mesmo `mexe`.

### 10. Corridas latentes, que hoje não acontecem

- **`openGroup` sem guarda de geração** (l.3654-3740).
  - O `sync()` em voo lê os globais `groupId` e `state` depois do `await`.
  - Se `openGroup` rodasse duas vezes na mesma página, o sync do evento A mesclaria em B e gravaria A dentro de B.
  - **Hoje não acontece:** trocar de evento com um aberto recarrega a página (l.3155-3165, 3999), e o `openGroup` só roda uma vez.
  - Recomendação (P): deixar isso explícito com um `if (groupId) return location.assign(...)` no topo, ou um contador de geração no `sync`.
- **Editar um item que outro aparelho apagou** (l.4567-4575). O `velho` não acha o item, e o salvar vira um gasto **novo** (sem `apagaItem`): o item apagado volta. Pode ser o comportamento desejado. Fica como pergunta, não bug.
- **`cutuca()`** (l.955-967). O listener de `scroll` só sai quando o botão aparece. Se não aparecer, ou o `rearmaAnims()` zerar a fila, ele fica pendurado e pode cutucar fora de hora. Baixa.
- **`ask()` / `askText()`** (l.2775-2835). Se outro `overlay()` tomar o lugar (por exemplo o `showLost` no meio), a promessa nunca resolve. Não achei uma flag segura nesse `await`, então hoje é inofensivo. Suspeita.

### 11. Flags desligadas pra todo mundo. **Decisão do dono · confirmado**

- `DIGITAL`, `GALERA` e `MESA` são `false` (l.43, 46, 50), pelo menos desde o começo do histórico disponível (31/10; o clone é raso).
- Só a digital tem 265 linhas no app (l.4040-4305) e mais 196 no `servidor/src/digital.js`. Ainda tem os ramos `temMesa()` / `temGalera()` / `temDigital()` espalhados (7 usos).
- Não é bug. É custo de leitura, de cobertura e de superfície (a rota da passkey na API).
- **Recomendação:** marcar a data de decisão de cada flag no comentário e, passado o prazo, ligar ou tirar.

### 12. O tamanho da página. **Informativo: é o custo real do "sem build"**

- O app.js tem 298 KB (**99 KB com gzip**), e 29% disso são linhas de comentário.
- Minificado com esbuild (que já está no `servidor/node_modules`), fica **48 KB com gzip**.
- A primeira visita vem quase sempre do link do zap, no 3G do bar. Isso é uns 50 KB a mais justo na abertura que importa. Depois o service worker guarda.
- **Não recomendo quebrar a regra.** Se um dia doer, o lugar seria o `pages.yml`, que já reescreve o index.html com `sed`: minificar só no deploy, com sourcemap. Decisão do dono.

### 13. Miudezas

- `diasDesde` (l.3842) faz `new Date(new Date(t).toDateString())`, que parseia uma string. Funciona em todo navegador, mas `new Date(y, m, d)` é o jeito direto. Baixa.
- `lerCentavos` (l.663) aceita `"1.234"` → 123 e número negativo. Hoje a `mascara` sempre formata antes (l.1293-1306), então não chega. Baixa: deixar como está ou validar com `/^\d{1,3}(\.\d{3})*,\d{2}$/`.
- `souFernando()` (l.221, 3122): qualquer pessoa que escolha o nome "Fernando" vê o botão "admin". A chave protege, então é só cosmético.
- O regex com combinantes literais `/[̀-ͯ]/` (app.js:5228, admin.js:15, dev.cjs) é invisível no editor. Melhor `/[\u0300-\u036f]/`, como na l.1272. Baixa.
- O `loadPixKeys` faz um GET por pessoa a cada 30 s (l.1096). É o preço da regra de que o `.read` não sobe acima de `key`. Correto, não mexer.
- O CLAUDE.md diz que "os cliques ficam na tabela `CLIQUES`", mas tem **61** `.onclick =` (quase todos nos cartões). A doc está desatualizada, o código está ok.

### Fora do meu recorte (pra revisão de segurança e privacidade)

- **"Trazer de volta"** (`showLost`, app.js:3516-3523) regrava no banco a cópia do aparelho de um evento que sumiu. Isso inclui evento apagado pelo `limpeza.yml` (2 anos) ou a pedido, pela LGPD (`admin/privacidade/`).
  - Qualquer aparelho com cópia ressuscita o evento.
  - Pode ser intencional pra "sumiu por erro", mas briga com o aviso de privacidade.

---

## Vale dividir o app.js de 6 mil linhas?

**Resposta curta:** não dividir a interface; extrair só a conta (o achado 4b).

| | um arquivo (hoje) | vários `<script>` comuns | módulos ES nativos |
|---|---|---|---|
| estado compartilhado | o IIFE fecha tudo | vira global (`window.*`), perde o encapsulamento | `import`/`export`, explícito |
| cache / `?v=` | um `?v=` por arquivo, o sed cobre | idem, um `<script>` por arquivo | **o `import './x.js'` não leva `?v=`**: precisa reescrever os imports no sed do deploy ou de um importmap, que é inline e pede outro sha256 na CSP |
| CSP | `'self'` basta | basta | basta (o importmap inline não) |
| `_serve.cjs` | troca `const DB` no app.js | ok se o DB continuar no app.js | idem |
| `_cobertura.cjs` | mede só `/app.js` | precisa medir N | precisa medir N |
| tipos | funciona | tipos entre arquivos via globais, pior | melhor (imports tipados) |
| teste unitário em node | só recortando texto | só com `vm` | `import` direto |
| primeira pintura | 1 pedido | N pedidos (HTTP/2, ok) | cascata de imports (precisa de `modulepreload`) |

- Dividir a interface por região (render, cartões, ficha…) não reduz acoplamento: as regiões leem e escrevem os mesmos ~25 `let` de "o estado da página". Seria a mesma bola em arquivos diferentes, com globais ou imports circulares.
- **O que vale:** a camada pura (clean, merge, canon, saldos, partes, migalha, acerto, pix/crc16, validação de chave, ultimoNiver), que não toca DOM nem estado global. Ela vai pra um `conta.js` comum.
- Isso mata a duplicação tripla, deixa testar dinheiro em node em milissegundos e custa um `<script>` a mais, coberto pelo sed que já existe.

## Prioridade sugerida

1. Achado 1 (PUT a cada poll) e `_banco.cjs` imitando o Firebase. P.
2. Achado 3 (Natal com data fixa). P.
3. Achado 2 (`syncFresco`). P/M.
4. Achado 8 (jsconfig e prettier cobrindo admin, tema e sw; `noUnusedLocals`). P.
5. Achado 4: primeiro o teste "as três contas batem" (P); depois, se quiser, o `conta.js` (M).
6. Achados 5 e 9. P.
7. Achado 6 (render só quando muda). M, com cuidado.

Não vale mexer: nomenclatura pt/en (não achei bug causado por ela; as chaves do localStorage seguem a regra), `strict` no TypeScript, framework, dividir a interface em módulos, memoizar o `device()` (é um JSON.parse de objeto pequeno), o viés do `sorteia`.
