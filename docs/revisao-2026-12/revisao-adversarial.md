# R · revisão adversarial dos relatórios 1 (código), 2 (segurança) e 4 (ferramental)

Base: `main` 8bb0cf4, 21/12/2026. Nada mudou no repo. Não toquei no Firebase nem na API de produção (só `curl` no site estático e `gh api` de leitura).
Provas novas em `/tmp/claude-0/s/150358011886/scratchpad/adv/` (`dobro.cjs`, `vazia.cjs`). Nenhum servidor ficou rodando.

Legenda: C = confirmado · P = parcial · R = refutado · NV = não verificável. Esforço: P (horas) / M (1–2 dias) / G.
Origem: 1 = 1-codigo, 2 = 2-seguranca, 4 = 4-ferramental.

## Tabela única (deduplicada)

| id | achado | origem | veredito | sev. final | esf. | vale? |
|---|---|---|---|---|---|---|
| A1 | PUT da sala inteira a cada poll porque o Firebase não guarda `[]` (e o PUT ecoa a sala) | 1 (#1), 4 (A1 em parte) | **C** (reproduzido) | **média** | P | **sim**: `canon` ignora `[]` + `?print=silent` + `_banco` jogando fora vazio |
| A2 | `await sync()` volta na hora com poll em voo → pagamento em dobro no quita (e "já anotaram?" pulado) | 1 (#2) | **C** (reproduzido) | **média** | P | **sim**, depois do A1 (o A1 alarga a janela) |
| A3 | NATAL com ano fixo: em nov/2027 o tema não liga | 1 (#3), 4 (F8, D6) | **C** | baixa (cosmético, silencioso) | P | sim, barato; junto vai o `'réveillon 2027'` do placeholder |
| A4 | conta em 3 cópias (app, sw, servidor) "já divergem" | 1 (#4), 4 (T1) | **P** | baixa | P (teste) / M (`conta.js`) | teste diferencial sim; `conta.js` não agora |
| A5 | constantes espelhadas (NATAL, MIGALHA, PARADO, API…) | 1 (#5) | C | baixa | P | só a regra "espelhos batem" no `_regras` |
| A6 | render inteiro a cada poll | 1 (#6) | C (o custo é complexidade; perda de foco/select = suspeita) | baixa | M | não agora; o A1 já corta metade |
| A7 | duplicações menores (`noBanco`/`postaApi`, SVGs…) | 1 (#7) | C | nenhuma | P | não |
| A8 | `admin.js`/`tema.js`/`sw.js` fora do tsc/prettier; `noUnusedLocals` | 1 (#8), 4 (F2, F3) | C (sw.js e servidor/src/digital.js falham no prettier; 1 var morta) | baixa | P | sim, junto do ESLint |
| A9 | `atualizaDatas` grava `changedAt` antes de baixar → lista velha "pra sempre" | 1 (#9) | **P** (só até a próxima mudança da sala ou abrir o evento) | baixa | P | sim se for mexer ali |
| A10 | corridas latentes (`openGroup`, `ask`, `cutuca`) | 1 (#10) | C que não acontecem hoje | nenhuma | — | não |
| A11 | flags `DIGITAL/GALERA/MESA` desligadas há tempo | 1 (#11) | C | decisão do dono | — | perguntar |
| A12 | app.js 99 KB gzip (48 KB minificado) | 1 (#12) | C | informativo | — | não (regra "sem build") |
| A13 | miudezas (`souFernando`, regex invisível, `lerCentavos`) | 1 (#13), 4 (T2) | C, inofensivas | nenhuma | P | não |
| A14 | "trazer de volta" ressuscita evento apagado (limpeza/LGPD) | 1 | **P**: é ação do usuário com a cópia dele, por desenho | baixa | P (texto) | só citar no aviso de privacidade |
| S1 | quem tem o link altera gasto em silêncio; merge "banco vence"; corrigir com "local vence" | 2 (#1) | **P / correção REFUTADA** | baixa | — | **não** o "local vence"; no máximo o alarme |
| S2 | pix: quem cadastra primeiro manda | 2 (#2) | C, inerente ao modelo | baixa | P | só a linha "confira o nome no banco" |
| S3 | regras: `fotos/pix` sem sala, `tok` sem limite, `shares` sem limite | 2 (#3) | **P**: regras C; não quebra o app (ordem ok); mas não fecha o DoS | baixa | P | só `tok` com teto folgado (≤128) |
| S4 | beacon da Cloudflare sem SRI | 2 (#4) | C | baixa | P | opcional (URL versionada + integrity) |
| S5 | código de 6 ≈ 2^30,8, ataque online | 2 (#5) | **P**: conta C; ataque caro e sem alvo | baixa | P | decisão do dono (ele encurtou de propósito) |
| S6 | token do admin lê tudo, inclusive `tok` | 2 (#6) | C (leitura); escrita NV | baixa | M | não agora |
| S7 | `CLOUDFLARE_API_TOKEN` no env do job (npm ci/test) | 2 (#7) | C | baixa | P (5 min) | **sim**, de graça |
| S8 | cota do KV esgotável pelo `/digital/desafio` | 2 (#8) | **P**: o `/inscreve` faz o mesmo; desligar a digital não fecha | baixa | P–M | não (push é opcional) |
| S9 | push pra qualquer URL https | 2 (#9) | C | nenhuma | P | não (lista de hosts pode quebrar push legítimo) |
| S10 | squat do tok do aviso | 2 (#10) | C | nenhuma | — | não |
| S11 | LGPD: texto promete rastro; órfãos; **"aviso sem link no app"** | 2 (#11) | **P**; o "sem link" é **R** | baixa | P | só ajustar o texto ("no app, …") |
| S12 | CSP `*.firebaseio.com` | 2 (#12) | C, mas o curinga está escrito nas regras do dono | nenhuma | P | não (fere regra do CLAUDE.md; quebra o `_serve`) |
| S13 | XSS / sw / admin / mesa | 2 (#13–14) | C (nada achado) | — | — | — |
| T1 | deploy não espera o teste da main | 4 (F4) | **C**, mas o vermelho do #418 foi flake | baixa-média | P | sim (`workflow_run`), aceitando re-run em flake |
| T2 | `qualidade` ≠ CI (falta o `servidor/`) | 4 (F1, D1) | C | baixa | P | sim |
| T3 | `_banco.cjs` não aplica as regras de `rooms` | 4 (T3, D2) | C | baixa | M | depois; o A1 já pede mexer no `_banco` |
| T4 | Pages publica o repo todo (lista negra) | 4 (F5) | C (CLAUDE.md, specs, package.json no ar) | baixa | P | opcional; hoje não há HTML de ferramenta publicado |
| T5 | peso morto: `og.png`=`og2.png`, `og3-6`; `specs/contas` 16 MB público | 4 (F6), 2 | C (og soltos sem referência) / `specs/contas` é **intencional** | baixa | P | tirar os og soltos sim; `specs/contas` é do dono |
| T6 | dependabot só nas actions | 4 (F7) | P: é decisão escrita no `dependabot.yml` | baixa | P | perguntar (o wrangler é o que envelhece) |
| T7 | sem backup do banco | 4 (A2) | C | média (prob. baixa, dano total) | P–M | decisão do dono (conversa com os 2 anos) |
| T8 | banda do Spark com polling | 4 (A1) | NV (não medido); o A1 dobra a conta | baixa até medir | P | medir no console |
| T9 | cron lê ≤44 salas/dia | 4 (A4) | não conferi a fundo | baixa | P | só se crescer |
| T10 | merge não comutativo / `deleted.slice(-500)` / `semMigalha` com órfão | 4 (T2) | C, mas só com dado forjado ou >500 exclusões; o `name` nunca é editado | nenhuma | P | não |
| T11 | "ESLint, Lighthouse, validador de HTML não valem" | 4 | **contraria decisão do dono** | — | — | ignorar |
| T12 | "largar o ritual do `?v=` reserva" | 4 (§5) | contraria regra do CLAUDE.md | — | — | só se o dono quiser |
| N1 | **novo**: CLAUDE.md diz "aviso de privacidade ainda sem link no app", mas o pé da nota já tem | próprio | C | baixa (doc) | P | sim, corrigir a doc |
| N2 | **novo**: o A1 alonga cada sync (GET+PUT) e por isso aumenta a chance do A2 | próprio | C (leitura) | — | — | consertar A1 antes do A2 |
| N3 | **novo**: campo novo na sala é apagado por qualquer aba com app velho aberta (`clean()` é lista branca e o sync regrava quando difere) | próprio | C (leitura) | baixa | — | registrar no CLAUDE.md/servidor junto da regra "regra nova aceita o app no ar" |

---

## Detalhes: confirmações com execução

### A1 · PUT a cada poll (CONFIRMADO, média)

- `app.js:362-363`: `clean()` sempre devolve `deleted: [...]` e `gone: [...]`, mesmo vazios. `app.js:600-601`: `canon(merged) !== canon(remote)` compara com o **remote cru** (não limpo). O Firebase não guarda array vazio (gravar `[]` apaga o nó), então sala sem nada apagado volta sem `deleted`/`gone`.
- `canon.cjs` (o do revisor, rodado de novo): `changed? true`; a única diferença é `"deleted":[]` e `"gone":[]`.
- `prova/puts.cjs` (rodado de novo): banco dos testes → **0 PUT** em 19 s parado; banco que joga fora vazio → **3 PUT** em 19 s (um por poll de 6 s).
- Pior do que o relatório diz: a sala só para de regravar se tiver **os dois**, `deleted` e `gone`. Tirar uma pessoa põe só em `deleted`, e `gone` continua vazio. Na prática, quase toda sala regrava.
- ETag/if-match não muda a conta: o conteúdo é igual, então o ETag não muda e o if-match passa. O PUT é feito e devolve a sala no corpo. O REST do Firebase não tem GET condicional (304), então o GET baixa tudo sempre. `?print=silent` corta o eco (204).
- Não conferi no Firebase de verdade (proibido). O comportamento do Firebase com `[]` é documentado.

### A2 · pagamento em dobro (CONFIRMADO, média)

- `app.js:584-587`: com `saving`, o `sync()` marca `deNovo` e volta sem esperar. O `quita()` (`app.js:4747`) faz `await sync()` e já calcula `settlements` no estado velho.
- `adv/dobro.cjs`: Ana deve R$ 45 pra Bia. Abro o "quitar" da Ana. Um GET de poll fica em voo (a resposta já saiu do banco antes, mas chega 2,5 s depois). Nesse meio, a Bia marca "recebi" no outro aparelho, e a Ana toca "quitei".
  - Com poll em voo: **`pagamentos no banco: 45 por Bia, 45 por Ana`**. A dívida vira ao contrário.
  - Sem poll em voo: `45 por Bia`. A proteção funciona.
- O 412 não salva: o retry baixa de novo e o `merge` une os dois pagamentos, que têm ids diferentes.
- Na prática: precisa dos dois marcarem quase juntos (é justo o caso do bar: "te mandei" / "marquei recebi") **e** de um poll em voo. Hoje cada poll é GET+PUT por causa do A1, então a janela é maior (N2). Tem "desfazer", então o dano é visível e reversível. Severidade média, conserto P (`syncFresco` esperando a promessa em curso).

### A3 · NATAL (CONFIRMADO, baixa)

- `app.js:58` e `tema.js:6`: `[new Date(2026, 10, 1), new Date(2027, 0, 7)]`.
- É bug e não intenção: o `anoNovo()` (`app.js:493`) é calculado e o comentário (`app.js:55`) fala de regra anual.
- Também tem ano fixo no placeholder `'réveillon 2027'` (`app.js:2947, 2977`).
- Baixei de média pra baixa: ninguém perde dado, só o tema não liga sozinho. Hoje (21/12) está no período e funciona.

### T1 · deploy sem esperar o teste (CONFIRMADO, mas…)

- `pages.yml`: `on: push` sem `needs` nem `workflow_run`.
- `gh api`: o sha 054894e6 (merge do #418) tem `Testes` = **failure** e `Deploy to GitHub Pages` = **success**.
- Mas o log mostra que a falha foi `tema.feature` › "no tema do celular, o recibo segue o claro e o escuro dele" (timeout de 5 s no predicado): **flake**, não regressão. O exemplo prova o mecanismo, não um dano.
- O `workflow_run` atrasa ~90 s e faz um flake travar o deploy (re-run na mão). O `regras.yml` continua subindo sozinho, o que é aceitável, porque a regra nova já tem que aceitar o app no ar. Vale.

### T4/T5 · Pages e peso (CONFIRMADO)

- `curl`: `tolisa.com.br/CLAUDE.md`, `specs/_banco.cjs`, `package.json`, `docs/qa.md`, `database.rules.json` e `og2.png` dão **200**. `specs/contas/` e `.github/...` dão 404.
- `git ls-files '*.html'` fora das páginas do app: **nenhum**. O `docs/termica` nem está no git. Então hoje não há HTML de ferramenta rodando no domínio; o risco é futuro. Baixa.
- `du`: `specs/contas` 16 MB; `og.png` e `og2.png` idênticos (`cmp`), nenhum `og*.png/jpg` da raiz referenciado (`git grep`). O repo é público.
- `specs/contas` está descrito no CLAUDE.md como base de teste e o README dela tira o GPS: é decisão do dono, não achado.

---

## Detalhes: refutações e parciais

### S1 · adulteração silenciosa (PARCIAL; a correção proposta é REFUTADA)

- É verdade que o `merge()` faz o banco vencer no mesmo id (`app.js:422-423`) e que o app nunca edita gasto no lugar: o `salvar` cria id novo e chama `apagaItem(velho, exp.id)` (`app.js:4508, 4576`); o desfazer filtra e põe em `deleted` (`app.js:4667`). Não achei atribuição a `.amount`, `.payer`, `.among` nem `.forgiven` em gasto existente.
- **"Alta" está errado.** No modelo do app, quem tem o link já pode, **pela própria tela**:
  - escolher ser qualquer pessoa no "quem é você?";
  - anotar gasto falso;
  - marcar pagamento por outra pessoa.
  
  O `curl` só tira o "mudou" da lista de apagados. O link é a senha, e todo mundo com ele é confiável por desenho.
- **"PUT `{v:2, updatedAt:1}` zera tudo" é falso.** `adv/vazia.cjs`: `merge(local cheio, {v:2,updatedAt:1})` devolve 2 pessoas e 1 gasto, e o aparelho regrava. O merge é união por id, então o primeiro aparelho aberto cura sozinho. O `DELETE` da sala tem o "trazer de volta" (`app.js:3507-3523`). Só o `deleted` forjado apaga sem rastro (`vazia.cjs`: 0 gastos, `gone` 0). Isso é real, mas exige forjar o pedido.
- **"Local vence" quebra a convergência.** Se dois aparelhos honestos tiverem versões diferentes do mesmo id, cada um regrava a dele a cada poll, sem fim, com 412 em cascata. Isso acontece com app de versões diferentes, `clean()` que mudou entre versões ou dado antigo. Também impede qualquer edição no lugar no futuro. **Não fazer.** No máximo o alarme "sumiu sem `gone`".

### S3 · regras (PARCIAL)

- `database.rules.json` confirma:
  - `fotos/$room` não exige sala (l.73-78);
  - `tok` é só `isString()` (l.68);
  - `shares/$p` não tem limite de chaves (l.35-37).
- **A ordem de gravação no app aceita "exigir `rooms/$room` existir":**
  - `enterRoom` faz `await apiPut(id, fresh(nome))` antes do `openGroup` (`app.js:3635`). Se falha, nem abre.
  - O pix só sai do `putPix`, com `groupId` aberto (`app.js:1211-1230`), inclusive no fluxo da turma (`app.js:3414-3417`, depois de a sala existir).
  - A foto só sai com o evento aberto e com `MESA` ligado.
  - O "trazer de volta" grava a sala antes de recarregar.
  
  Então a regra nova não quebra o app no ar.
- **Mas ela não fecha o DoS.** Criar a sala antes custa um pedido, e a própria sala aceita até 10 000 gastos × 100 `among` (dezenas de MB). Não há limite de tamanho de sala em regra de RTDB. O ganho real é pequeno.
- **Vale só o teto no `tok`.** Use um teto folgado (≤128), porque o histórico é raso e não dá pra provar que nenhum `tok` antigo passa de 64. Um `tok` acima do teto travaria a chave na regravação.

### S5 · código de 6 (PARCIAL)

- A conta está certa: 36⁶ − 26⁶ − 10⁶ = 1 866 866 560, e log₂ dá **30,80**. O `codigoNovo()` exige letra e número (`app.js:3565-3570`).
- **O ataque online é caro e sem alvo.** Com N eventos vivos são 1,87·10⁹/N GETs por acerto (N=500: 3,7 milhões), e acha um evento qualquer, não o de alguém específico.
- **O efeito colateral (banda do Spark) é DoS, e DoS sai mais barato baixando uma sala conhecida em laço.** O código maior não muda isso.
- O dono encurtou de 10 pra 6 de propósito, e os eventos antigos só com o nome se abrem digitando o nome (`app.js:3575-3591`, "abrir esse mesmo"). Esse é o furo maior, e é legado aceito.
- Detalhe: o comentário do `pareceLink` (`app.js:3558`) ainda fala em "os 10 de agora".

### S8 · cota do KV (PARCIAL)

- Confirmado que `/digital/desafio` grava no KV sem nada exigido (`digital.js:144-147`). A rota está sempre no roteador (`index.js:485`), e chamada sem Origin passa (`index.js:473-474`).
- Mas o `/inscreve` com uma `sala` hex qualquer também grava (o `tok:` e o `sub:`, `index.js:119-145`) sem conferir se a sala existe. Desligar a digital não fecha a cota.
- O impacto é o aviso no celular parar por um dia. O app segue. Baixa.

### S11 · LGPD (PARCIAL; "sem link" REFUTADO)

- `index.html:76` tem `<a id="privLink" href="admin/privacidade/">privacidade</a>` no pé da nota, com estilo em `style.css:383` (commit c468667, "pé da nota: link pra privacidade").
- O relatório 2 repetiu o CLAUDE.md, que está desatualizado (N1).
- O texto "pra ninguém sumir com conta sem deixar rastro" (`admin/privacidade/index.html:117-118`) vale **no app**. Trocar por "no app, …" custa uma linha.

### A4 · três cópias da conta (PARCIAL)

- `prop/tres.mjs` (rodado de novo): **0 divergências em 20 000 salas** no formato do banco.
- As divergências do relatório 1 só aparecem com dado que as regras recusam ou que o próprio app limpa na próxima gravação: nome vazio, id fora do formato, `among` > 100. A pessoa sem nome some no próximo PUT de qualquer aparelho, porque o `clean()` regrava sem ela.
- A ordem de chave com id só de dígitos tem chance ~3,5·10⁻⁵ por pessoa (`uid()` = 8 de 36).
- O fuso só muda o dia na hora entre 23h e 0h de Brasília pra quem está fora do horário de Brasília.
- **Nenhum caso que um usuário veja na prática.** O teste diferencial (P) vale como trava; o `conta.js` (M) não agora.

### A9 · `atualizaDatas` (PARCIAL)

O furo existe (`changedAt` gravado antes do segundo fetch), mas não é "pra sempre". A próxima mudança da sala faz `v > e.at` de novo, e abrir o evento refaz o snapshot. Baixa.

### T6 · dependabot (PARCIAL)

O próprio `dependabot.yml` diz: "o site não tem dependência npm, e as ferramentas o `npm audit` do CI vigia". É escolha. O argumento do wrangler envelhecido é o único bom; fica como pergunta.

### T10 · propriedades do merge (sem severidade)

O `name: a.name || b.name` só importaria se o nome do evento fosse editável, e ele só é gravado na criação e no `!state.name` (`app.js:3698`). O empate de `at` só muda a ordem de exibição, transitória. O `slice(-500)` exige mais de 500 exclusões num evento.

### S12 · CSP

O CLAUDE.md lista `*.firebaseio.com` nas regras que não se quebram. O `_serve.cjs`, nos testes, usa `https://fake-db.firebaseio.com` pela rota do playwright, então o host exato quebraria os cenários se a CSP não fosse reescrita também. Sem XSS, o ganho é zero hoje.

### Contradições com o dono

- O relatório 4 diz "ESLint, Lighthouse CI e validador de HTML: não vale". **O dono já decidiu que quer os três.** Ignorar.
- O relatório 4 sugere largar o `?v=` de reserva, que é regra do CLAUDE.md (deploy). Só com aval do dono.
- O relatório 2 sugere trocar a CSP pelo host exato, que contraria a regra escrita (ver S12).

---

## Achados próprios

- **N1 · CLAUDE.md desatualizado.** Na linha do `admin/`, diz "`admin/privacidade/` … ainda sem link no app". O link está no `index.html:76`. Isso já induziu um revisor ao erro.
- **N2 · o A1 alarga a janela do A2.** Com cada poll fazendo GET+PUT (mais o eco), o `saving` fica `true` por mais tempo, e o `await sync()` do quitar e do anotar cai mais vezes no "volta na hora". Consertar o A1 primeiro já reduz o A2.
- **N3 · app velho aberto apaga campo novo da sala.** O `clean()` é lista branca (`app.js:301-366`) e o `sync()` regrava quando `merged` difere do `remote`. Uma aba ou PWA aberta há dias com o app anterior tira o campo de todo gasto a cada poll. O SW é rede-primeiro, mas só troca no recarregamento.

  A regra do CLAUDE.md, "regra nova aceita o app no ar", cobre o banco e não esse caminho. **Campo novo em `rooms` precisa ser opcional e tolerar sumir por um tempo.** Vale uma linha no CLAUDE.md. Severidade baixa (raro mudar o formato), mas é armadilha silenciosa.
