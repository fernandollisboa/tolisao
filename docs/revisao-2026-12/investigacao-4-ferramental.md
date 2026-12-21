# 4 · Ferramental, testes, CI, DX e arquitetura geral

Revisão só de leitura em /home/user/tolisao (HEAD 8bb0cf4). Nada foi editado no repo, nada foi publicado. Os protótipos
estão em /tmp/claude-0/s/150358011886/scratchpad/prop/ (`prop.mjs`, `tres.mjs`, `comut.mjs`, `orfao.mjs`,
`regras-clean.mjs`). Severidade: alta / média / baixa. Esforço: P (horas) / M (1–2 dias) / G (semana+).
"Suspeita" = não confirmei.

---

## 0. Medições

| o quê | resultado |
|---|---|
| `npm ci` (raiz) | 2 s com cache; node_modules 84 MB |
| `npm test`, 1ª rodada | **225 cenários, 1639 passos, todos verdes; 67,5 s de relógio** (4 núcleos, `workers: '100%'`), 4 min de CPU |
| `npm test`, 2ª rodada | 225/225 verdes; 76 s (a máquina estava dividida com o benchmark de outro agente: o tempo é só indicativo) |
| mais lentos | ~3 s cada: anotar › apagar/editar/excluir item, acerto › desfazer um pagamento; tema › natal 4 s na 2ª |
| `npm run cobertura` | **90,7% das linhas do app.js (3956 de 4363)**, 95 s |
| `servidor`: `npm ci` | 16,6 s, **280 MB** (152 MB é o binário `workerd` do wrangler) |
| `servidor`: `npm test` | **89 cenários / 715 passos em 2,7 s**, verdes |
| `npm run types` | 0,37 s (TypeScript 7.0.2, o nativo) |
| CI `tests.yml`, histórico | 200 rodadas: 190 verdes, 9 vermelhas; dura ~1,5–1,7 min |
| tamanhos servidos | app.js 298 KB (99 KB gzip), style.css 97 KB (28 KB gzip), sw.js 17 KB |
| `npm run contraste -- --tema=neon --tela=quitar` (teste de fumaça da ferramenta) | funciona: "tudo acima do mínimo" |
| `node --check` em todo `.cjs`/`.mjs` de specs/, servidor/specs e .github/scripts | todos ok |

**Flakiness:** localmente 2/2 rodadas verdes. No CI, das 9 vermelhas, 2 foram o mesmo cenário (`tema.feature` › "no
tema do celular, o recibo segue o claro e o escuro dele" › "Então o recibo é escuro", timeout de 5 s no predicado),
uma delas **no push da main** (run 50552383010, merge do #418); 1 foi timeout de 60 s em `acerto.feature` › "quem recebe
perdoa depois de quem deve já ter marcado paguei" (run 50548527190). O commit 8b1a298 ("o tema do celular repinta
mesmo quando o Chrome engole o aviso de troca", #412) parece ter tratado o do tema. **Suspeita** de instabilidade
residual no do acerto; nenhuma sha teve vermelho e verde lado a lado nas últimas 200, então não dá pra cravar.

---

## 1. Testes

### T1 · A conta é testada só pelo navegador e existe em três cópias sem teste que compare as três (média, P)

**Evidência.** `balances()/semMigalha()/soma()/settlements()` em app.js:743-803; a mesma conta reescrita em
sw.js:155-196 (`partesDe`, `semMigalha`, `acerto`) e em servidor/src/index.js:212-290 (`saldos`, `partesDe`,
`semMigalha`, `acerto`). `ultimoNiver` está em sw.js:53 e servidor/src/index.js:295. A regra é disciplina: "mexeu num,
mexa nos três" (servidor/CLAUDE.md; comentário em sw.js:166). Os cenários do site passam por essa conta, mas pelo
navegador (3 s por cenário) e nunca comparam app × sw × servidor.

**O que rodei.** `prop/tres.mjs` carrega as regiões do app.js num `vm` (as `#region` já são garantidas pelo
`_regras.cjs`), o sw.js inteiro num `vm` com `self` falso, e importa o `acerto` do servidor. Em **20 000 salas
sorteadas no formato do banco, as três cópias deram o mesmo acerto (0 divergências)**. Ou seja: hoje está certo, mas
nada impede a próxima mudança de divergir.

**Recomendação (sem dependência, sem mexer no app.js):** `specs/unidade/*.test.mjs` rodando com `node --test`
(nativo no Node 22/24), num script `npm run unidade` (<1 s), dentro do `qualidade` e do `tests.yml`:

1. `_app.mjs`: lê o app.js, recorta as regiões por nome (`a conta: limpar e mesclar`, `dinheiro`,
   `a conta: saldos e quem paga quem`, `pix`) e roda num `vm.createContext({ MIGALHA, CURRENCY, state })`, devolvendo
   `clean, merge, canon, balances, settlements, shares*, centavos, reais, lerCentavos, crc16, pixCode`. É o mesmo
   espírito do `_regras.cjs`, que já recorta o `clean()` por regex. O protótipo tem 6 linhas (`prop/prop.mjs`, topo).
2. **Diferencial** app × sw × servidor com salas sorteadas (o `tres.mjs`, ~25 linhas, semente fixa).
3. **Propriedades** com gerador próprio de 20 linhas (LCG com semente; não precisa de fast-check): soma dos saldos = 0;
   aplicar o `settlements()` zera todo mundo; no máximo n−1 transferências; `clean(clean(x)) = clean(x)`;
   `merge(a, a) = a`; `merge(merge(a,b), b) = merge(a,b)`.
4. **`clean(x)` passa no `.validate` de `rooms/$room`**: o `_regras.cjs` já tem um avaliador de expressão de regra
   (linhas ~55-70, usado só no pix). O protótipo `prop/regras-clean.mjs` estende ele pra árvore de `rooms` (~30 linhas).
5. **Pix**: `pixCode()` e `crc16()` contra um vetor fixo do manual do BR Code (hoje só o cenário que lê o QR com jsQR).
6. **O conflito de edição do `merge()`** (app.js:400-414, dois aparelhos editando o mesmo item): é um dos maiores
   trechos **sem cenário** na cobertura e é lógica pura; cabe em três asserts.

**Fase 2, só se o diferencial começar a pegar divergência (M):** tirar a conta pra um `conta.js` clássico, como o
`qr.js` (`globalThis.Conta = {...}`), carregado pelo index.html antes do app.js, pelo sw.js com `importScripts`, e
importado pelo servidor (o wrangler já empacota). Some com as três cópias, mas acopla os deploys (o `servidor.yml` teria
que olhar `conta.js` também) e mexe no cache do SW. Hoje não compensa: o teste diferencial dá 90% do valor por 10% do
custo.

### T2 · O que as propriedades acharam (baixa)

Rodado com `prop/prop.mjs`, `comut.mjs` e `orfao.mjs`. Separei o que é real do que é falso positivo:

- **Real, baixa:** o `merge()` **não é comutativo**: (a) `name: a.name || b.name` (app.js:~427) faz o local ganhar;
  (b) empate de `at` deixa a ordem dos itens depender de quem é `a` (sort estável): `[g2,g3]` vs `[g3,g2]`. O
  `zerouEm()` depende da ordem, então dois aparelhos podem, em tese, cortar o "Falta pagar" em pontos diferentes. Se
  quiser: desempate por `id` no sort (uma linha).
- **Real, baixa:** `deleted: [...deleted].slice(-500)` (app.js:432). Reproduzido: com 501 exclusões o tombstone mais
  velho sai, e um `merge` com um cache velho **traz o item apagado de volta**. Só pega evento com >500 exclusões.
- **Real, baixa (dado torto):** o `semMigalha()` (app.js:752) joga **qualquer** desequilíbrio no maior saldo, não só a
  migalha. Gasto com `shares` e um participante fora da turma (id válido, o banco aceita): a parte dele some e o pagante
  perde a diferença em silêncio (`orfao.mjs`: R$ 90 entre a, b, z; a fica com +30 em vez de +45). No caminho sem `shares`
  o mesmo gasto redivide entre os presentes. Sugestão: só ajustar se |sobra| ≤ n×MIGALHA, senão recalcular igual
  entre os presentes, como no caminho sem `shares`. As três cópias têm o mesmo comportamento.
- **Falso positivo, descartado:** `lerCentavos('1.234') = 123` e `lerCentavos('1,005') = 100`. A máscara do campo
  (app.js:1294) só gera "1.234,56", então não chega na tela.
- **Falso positivo, descartado:** o `clean()` não limita o `amount` e o banco recusa ≥ 1e10 (`regras-clean.mjs`
  confirma a recusa), mas a máscara corta em 9 dígitos. Fica só como motivo pra ter a propriedade 4.

### T3 · O banco falso não aplica as regras de `rooms` (média, M)

O CLAUDE.md diz que "`_banco.cjs` imita o Firebase com as regras". Não é bem isso: o PUT de sala grava qualquer coisa
(specs/_banco.cjs:70, `this.arvore.rooms[partes[1]] = v`), e as regras de `pix`, `fotos` e `visitas` estão
**reescritas à mão** (linhas 30-48), não lidas do `database.rules.json`. Hoje o descompasso `clean()` × regras só é pego
pelo regex de limites do `_regras.cjs` (que confere 4 tamanhos e a lista de campos).
**Recomendação:** tirar o avaliador do `_regras.cjs` pra um `specs/_avalia.cjs` e fazer o `_banco` validar todo PUT
contra o `database.rules.json` de verdade. Assim os 225 cenários passam a exercitar as regras reais, sem cenário novo
(não fere a regra "validação de banco não vira cenário"). O emulador oficial do Firebase não vale: é Java e pesa.

### T4 · servidor/: bom como está (sem achado)

89 cenários em 2,7 s, `fetch` de verdade bloqueado no `After`, KV que conta gravações, relógio controlado. É o melhor
pedaço de teste do projeto. A única coisa: o `npm ci` dele baixa 280 MB (wrangler + workerd) em todo PR só pra rodar o
cucumber. Com o cache do npm do setup-node isso custa ~10-15 s. **Não vale mexer.** (Se um dia incomodar:
`npm ci --omit=optional` talvez pule o workerd. **Suspeita**, não testei.)

### T5 · Velocidade e paralelismo do Playwright: não mexer

67 s locais, ~1,5 min de CI no total, sem trace, um worker por núcleo, animação zerada por CSS. Shard ou matriz de CI
pra um job de 90 s só aumenta a complexidade. O que de fato deixaria mais rápido é tirar lógica pura do navegador (T1),
não paralelizar mais.

---

## 2. Ferramental e CI

### F1 · `npm run qualidade` não é "o mesmo que o CI cobra" (média, P)

package.json:13 roda sintaxe, prettier, tipos, regras e `npm test`. O `tests.yml` roda também os **testes do
`servidor/`** (e o `npm audit`). O CLAUDE.md ("tudo junto … `npm run qualidade`, o mesmo que o CI cobra") e o
CONTRIBUTING repetem a promessa. Quem mexe só no servidor/ e roda `qualidade` sai verde e cai no CI.
**Correção:** `"servidor": "npm --prefix servidor test"` e incluir no `qualidade` (precisa do `npm ci` lá; dá pra
pular com aviso se não houver `servidor/node_modules`).

### F2 · tsc: dá pra apertar sem dor (baixa, P)

Com o jsconfig atual (`strict: false`):
- `--noUnusedLocals --noUnusedParameters`: **3 erros** (app.js:369 `k`, app.js:5204 `traco`, qr.js:112 `x`).
- `--noImplicitReturns`: 6. `--noFallthroughCasesInSwitch`: 0.
- `--strictNullChecks`: 198; `--strict`: 531. **Não ligar**: o custo não se paga num arquivo de 6000 linhas sem build.

Ligar `noUnusedLocals`, `noUnusedParameters` e `noFallthroughCasesInSwitch` no jsconfig, que dá conta do código morto.
Por isso o **knip não se aplica** (não há import/export; o tsc enxerga variável local sem uso dentro do IIFE).

### F3 · sw.js e servidor/src fora do tsc, e dois arquivos fora do prettier (baixa, P)

- `servidor/src/*.js` tem JSDoc (53 anotações) mas nenhum tsc roda nele. Com `lib: ["es2022","webworker"]` dá **1 erro
  só** (index.js, `motivo` em união sem estreitar). Um `servidor/jsconfig.json` e pronto.
- `sw.js` (243 linhas, sem `@ts-check`): com `lib: ["es2022","webworker"]` dá 22 erros, quase todos `Event` sem tipo
  (`e.waitUntil`, `e.request`). Resolve com `/** @param {FetchEvent} e */` e um `/// <reference lib="webworker" />`.
  **Atenção:** não ponha `dom` e `webworker` no mesmo projeto (testei: 459 erros de lib duplicada). Precisa de um
  jsconfig separado.
- `prettier --check` falha em `servidor/src/digital.js` e `sw.js`. O CI só confere app.js, qr.js e mesa.js.
- Script: `"types": "tsc -p jsconfig.json && tsc -p jsconfig.sw.json && tsc -p servidor/jsconfig.json"` (cada um
  leva menos de 0,5 s).

### F4 · O deploy não espera o teste da main (média, P)

O `pages.yml` roda no push da main ao mesmo tempo que o `tests.yml`, sem `needs`. Já aconteceu: o push do merge do #418
deixou o `tests.yml` vermelho (run 50552383010) e o site subiu do mesmo jeito (pages: 96/100 verdes, 4 canceladas). Dois
PRs verdes contra uma main velha formam uma combinação que só é testada depois de publicada.
**Recomendação:** `pages.yml` com `on: workflow_run: { workflows: [Testes], types: [completed], branches: [main] }` e
`if: github.event.workflow_run.conclusion == 'success'` (mais `workflow_dispatch`). O deploy atrasa ~90 s. O
`regras.yml` pode ficar como está, porque a regra já passou no PR e precisa subir junto.
(Alternativa: "Require branches to be up to date" na proteção. Força rebase em todo PR, e pra uma pessoa com vários
PRs da IA em paralelo isso irrita. Não recomendo.)

### F5 · O Pages publica o repo inteiro por lista negra (baixa→média, P)

`pages.yml` sobe `path: .` e tira só `servidor`, `specs/contas` e `docs/termica`. Conferido com curl: estão no ar
`https://tolisa.com.br/CLAUDE.md` (200), `specs/_banco.cjs`, `specs/features/pix.feature`, `package.json`, `docs/qa.md`,
`database.rules.json`, `og2.png`. O repo é público, então não vaza segredo. Mas toda pasta nova de ferramenta cai no
mesmo domínio do app, com acesso ao localStorage dele (o próprio comentário do `docs/termica` no pages.yml descreve esse
risco). A lista negra já precisou de 3 entradas.
**Recomendação:** lista branca. Um passo `mkdir _site && cp -r index.html app.js style.css qr.js sw.js tema.js vai.js
manifest.json CNAME *.png fonts og admin mesa c fiado pago quitado semverba sextou _site/` (e as imagens que o app usa),
com `path: _site`. Um cenário/regra que abre cada arquivo referenciado no index.html garante que nada ficou de fora.

### F6 · Peso morto no repo e no site (baixa, P)

- Raiz: `og.png` e `og2.png` (**idênticos**, `cmp` ok, 741 KB cada), `og3.jpg`…`og6.jpg` (~720 KB). `git grep` não
  acha referência a nenhum. Vão pro ar.
- `specs/contas/`: **16 MB** de fotos de conta de bar. Nenhum teste nem script lê (grep vazio). O README da pasta diz que
  eram a régua do OCR, que saiu em 01/11. Estão num repo **público**.
- `docs/itens-opcoes.png`, `docs/readme/passeio.gif` (2,5 MB): ok se o README usa; o gif pesa.
Remover os og soltos; mover `specs/contas` pra um asset de release ou repo privado até existir um leitor que use.

### F7 · Dependabot só nas actions (baixa, P)

`.github/dependabot.yml` olha só `github-actions`. Playwright, prettier, typescript, playwright-bdd, cucumber e
**wrangler** só sobem na mão. O wrangler velho com `compatibility_date` novo é o que mais tende a quebrar um deploy.
Adicionar `package-ecosystem: npm` pra `/` e `/servidor`, mensal, agrupado, `versioning-strategy: increase`. O
`tests.yml` já valida. Renovate: não vale a troca.

### F8 · O natal tem ano fixo, em duas cópias (baixa→média, P)

app.js:57 `NATAL = [new Date(2026, 10, 1), new Date(2027, 0, 7)]` e tema.js:6 com o mesmo par. O CLAUDE.md descreve
como regra anual ("o natal é o padrão de 1º/nov a 6/jan"). Em novembro de 2027 o tema não liga sozinho, e as falas de
"feliz 2027" dos cenários (tema.feature:63-65) também têm o ano fixo. **Confirmar com o dono se é de propósito.** Se a
regra é anual, calcular por mês/dia (`m >= 10 || (m === 0 && d < 7)`) nas duas cópias, com um teste de unidade.

### Scripts que valem

| script | o que faz | custo |
|---|---|---|
| `npm run unidade` | `node --test specs/unidade/`: diferencial app×sw×servidor, propriedades da conta e do merge, `clean`⊆regras, pix (T1) | <1 s, zero dependência |
| `npm run types` (ampliado) | três projetos tsc: site, sw, servidor (F3) | +0,5 s |
| `npm run servidor` | `npm --prefix servidor test`, e entra no `qualidade` (F1) | 3 s |
| `npm run qualidade` | sintaxe + formato + tipos (3) + regras + unidade + servidor + e2e: aí sim igual ao CI | — |
| `npm run formata` | incluir `sw.js` e `servidor/src` (F3) | — |

### O que NÃO vale pra um projeto de uma pessoa

- **ESLint** (com ou sem plugins): tsc + prettier + `_regras.cjs` + `noUnusedLocals` já cobrem o que importa. Mais um
  config pra manter.
- **knip / código morto por import**: não há módulos (F2 cobre).
- **Lighthouse CI**: lento, instável, e o que ele mede (peso, cache) está sob controle.
- **Validador de HTML**: o HTML de verdade mora em template string no app.js. **Checador de links**: o `_regras` já
  confere as `og:`.
- **Orçamento de tamanho com limiar**: vai contra a filosofia escrita no `_regras.cjs` ("nada de limite que alguém
  sobe pra passar"). Se quiser só olhar, imprima o tamanho gzip no resumo do job, sem travar.
- **CODEOWNERS**: um dono só. **Husky/pre-commit**: o hook do Claude (`.claude/hooks/confere-app.sh`) + o CI bastam, e o
  husky seria dependência.
- **Sharding/matriz do Playwright, Renovate, migração pra `strict`**.
- **fast-check**: dá pra fazer o gerador na mão (20 linhas). Seria aceitável como devDep se quiser *shrinking*, mas
  não é necessário.
- **Talvez:** `@axe-core/playwright` num `npm run a11y` manual, como o `contraste` (3-4 telas, fora do CI). Baixa
  prioridade, porque o `_regras` já cuida do `<a>` sem href e o `contraste` cuida da cor.

---

## 3. Arquitetura

**Veredito: o modelo atual (estático no Pages + Firebase RTDB por REST sem SDK + Worker só pro que precisa de servidor)
está adequado e é o certo pra este tamanho.** O que sustenta isso: o id da sala é o sha-256 do código, então o próprio
código funciona como capability; o `.read` fica no `$room`; o sync faz GET com ETag + merge + PUT com `if-match` e
re-tenta no 412; e o Worker só faz push, cron, passkey e painel. Lock-in baixo a moderado: o REST é JSON puro e o que
custaria portar são as regras.

Riscos, em ordem:

- **A1 · Banda do plano grátis do Firebase com o polling (média, suspeita, não medido).** Cada aba visível faz GET da
  **sala inteira** a cada 6 s (app.js:24, `POLL_MS`; app.js:636-642) e, a cada 30 s, um GET por pessoa da chave pix
  (`loadPixKeys`, app.js:1097). Conta de guardanapo: uma sala de 30 KB com 10 aparelhos por 3 h dá 10×1800×30 KB ≈
  540 MB numa noite, contra 10 GB/mês do Spark. **Medir primeiro** (console do Firebase › Usage › Downloads).
  Se apertar: (a) **polling adaptativo**, 6 s logo depois de mexer e 30-60 s parado (P, sem risco); (b) o streaming
  REST do Firebase (`EventSource` em `rooms/<id>.json`, sem SDK, a CSP já cobre `*.firebaseio.com`) manda só o delta,
  mas cada aba vira conexão simultânea e o Spark limita em 100, o que numa festa grande é pior. Comece pelo (a).
- **A2 · Não há backup do banco (média, P-M).** O Spark não faz backup, e o app grava a **sala inteira** por PUT, então
  um bug no `clean()`/`merge()` que suba pro ar apaga dado de verdade, sem volta. Proposta: um workflow semanal com a
  `FIREBASE_SA` baixa o `rooms.json`, **cifra com uma chave pública** (age/openssl; o repo é público e o artefato
  também é baixável) e guarda com retenção curta (7-14 dias). Isso conversa com o prazo de 2 anos do aviso de
  privacidade: **decisão do dono**.
- **A3 · Fotos em base64 no RTDB (baixa hoje, atrás da flag `MESA`).** Até 400 KB por evento (app.js:2490); 1 GB de
  armazenamento do Spark é ~2500 fotos, e cada abertura baixa a foto. Antes de tirar o `MESA` da flag, considerar o R2
  (a conta da Cloudflare já existe).
- **A4 · Capacidade do cron (baixa hoje).** O cron diário lê no máximo 44 salas (`FETCH_POR_VEZ = 45`,
  servidor/src/index.js:40, com sorteio em 372-377), e o mêsversário vale por 7 dias. Passando de umas 40 salas com aviso
  ligado, vai perder aniversário. Saída barata: mais horários no `[triggers]` (cada execução tem a cota própria de
  subrequests). **Suspeita:** confirmar o limite de cron triggers do plano grátis.
- **A5 · Mover tudo pro Worker (Durable Objects/D1)? Não agora.** Ganharia um backend só, validação em JS
  compartilhada com o `clean()` e WebSocket no lugar do polling. Custaria migrar dados com código vivo, reescrever as
  regras como código e encarar o limite grátis do Workers (100 mil requisições/dia; o polling de 6 s gastaria isso mais
  rápido que a banda do Firebase). Pra uma pessoa, o risco é alto. **Gatilhos pra reavaliar:** banda acima de 50% do
  Spark, foto da conta em produção, ou precisar de lógica no servidor na hora de gravar.

---

## 4. Documentação × código

Conferido e **correto**: o sumário bate com as 25 `#region` (o `_regras` cobra); as flags `DIGITAL`/`GALERA`/`MESA` e o
`?testes` (app.js:43-50, 218-220); a limpeza no dia 3 (`'17 9 3 * *'`); `FETCH_POR_VEZ = 45` e `PARADO_MS`; os passos
do `tests.yml`; o hook do `.claude/settings.json`; o `servidor.yml`.

Divergências reais:

- **D1** `qualidade` ≠ CI (F1). CLAUDE.md e CONTRIBUTING.
- **D2** "`_banco.cjs` imita o Firebase com as regras": não aplica as de `rooms`, e as outras estão reescritas (T3).
- **D3** A região "a conta: limpar e mesclar" (app.js:287-529) carrega, depois do `merge()`, a limpeza de flags velhas,
  o `?galera`, o `?mesa`, os temas, o natal e o `aplicaTema()` (app.js:437-528). O `_regras` confere o nome das regiões,
  não o que tem dentro. Mover pra "config" ou abrir uma região "tema". (baixa, P)
- **D4** Cada seção tem dois cabeçalhos (`// #region x` + `// ---------- y ----------`, com textos diferentes) e o
  `_regras` policia os dois. Bastaria o `#region`. (baixa)
- **D5** "`npm run formata` (prettier no `app.js`)": também formata qr.js e mesa/mesa.js. (trivial)
- **D6** NATAL descrito como anual e implementado com ano fixo (F8).
- Menores: `_festa.cjs`, `_ficha.cjs`, `_lerdos.cjs`, `_pontos.cjs` e `icone.cjs` não aparecem no mapa do CLAUDE.md.
  Aceitável.

---

## 5. Obsessões e o que falta

**Energia demais:**
- **Defesa contra cenário improvável com custo recorrente:** o `?v=` "reserva" no index.html, que tem que subir à mão
  (data + letra) em toda mudança visual, só pra se alguém voltar o Pages pra "deploy from a branch". O `pages.yml` já
  troca pelo SHA e avisa. Isso é uma configuração do repositório: trave ela e largue o ritual.
- **Prosa repetida:** CLAUDE.md, CONTRIBUTING, servidor/CLAUDE.md, servidor/README, 3 skills e docs somam ~66 KB, com
  as mesmas regras em 2 ou 3 lugares e um "mudou aqui, mude lá" (que é a mesma doença da conta em três cópias). O
  CONTRIBUTING podia apontar pro CLAUDE.md em vez de repetir.
- **Comentários narrativos longos** em todo lugar. Ajudam a IA, mas o que a IA mais precisa é teste que trave, não
  parágrafo.
- **Ferramentas visuais** (preview, video, readme, contraste, gorro, icone: ~890 linhas fora do CI): servem às skills e
  o `contraste` funcionou no teste de fumaça. Não é excesso grave.

**Energia de menos:**
- teste de unidade da conta e do merge (T1), que é o coração do app;
- deploy esperando o teste da main (F4);
- backup do banco (A2);
- medir a banda do Firebase antes de ela virar problema (A1).

---

## 6. Prioridade sugerida

1. T1 `npm run unidade` (diferencial + propriedades + pix + conflito do merge): P, média.
2. F4 deploy depois do teste da main: P, média.
3. F1 `qualidade` = CI: P, média.
4. A2 backup cifrado: decisão do dono, P-M.
5. T3 `_banco` com as regras de verdade: M, média.
6. F2/F3 tsc apertado + sw + servidor: P, baixa.
7. F5/F6 publicar por lista branca e tirar peso morto: P, baixa.
8. F7 dependabot npm, F8 natal anual, D3 região do tema: P, baixa.
9. A1 medir a banda; polling adaptativo se precisar.
