# CLAUDE.md · servidor/

A API do tô lisa: um Worker da Cloudflare em JS puro (`tolisa-api`, KV `tolisa`). O que ele faz, as rotas, o
KV, os secrets e o deploy estão no [README.md](README.md): leia antes de mexer. O CLAUDE.md da raiz vale pro
resto do projeto (pt-BR em tudo, resposta curta, issues proativas); aqui fica só o que é desta pasta.

## regras que não se quebram

- **sem dependência no Worker.** `src/` só usa API web padrão (fetch, WebCrypto, KV). `package.json` é só
  ferramenta: `wrangler` (sobe) e `@cucumber/cucumber` (os cenários), os dois em `devDependencies`. A unidade
  é `node --test`, sem dependência.
- **o corpo do pedido nunca é confiável além dos ids.** O `/avisa` relê o lançamento no Firebase; id passa por
  regex (`SALA`, `ID`, `TOK`) antes de virar chave de KV.
- **o push vai vazio.** A API nunca manda valor nem nome: quem escreve o texto é o `sw.js` do site.
- **KV é contado** (1000 gravações por dia no plano grátis) **e o cron tem 50 `fetch` por execução**
  (`FETCH_POR_VEZ = 45`). Código novo que grava ou lê em laço tem que dizer quanto gasta. Escrever o que já está
  lá é desperdício: confira antes de gravar.
- **o `tok` só existe como sha-256** (`tok:<sala>:<pessoa>`): quem inscreve primeiro manda. O `tok` do pix
  **nunca** vem pra cá.
- **chaves VAPID não se trocam**: derruba todas as inscrições. O `servidor.yml` só gera na primeira vez.
- **`VISITAS_SA` é conta de serviço SÓ DE LEITURA.** Nunca a `FIREBASE_SA`, que publica as regras do banco.
- **a conta de saldo e de quem paga quem** (`saldo`, `acerto`) e o mêsversário (`ultimoNiver`, `mesversarios`)
  espelham o `balances()`/`settlements()`/`aniversario()` do `app.js` e do `sw.js`. Mexeu num, mexa nos três.
- **a sala que o MCP grava passa pelo `limpa()`** (`src/conta.js`), que espelha o `clean()` do `app.js`: campo novo na
  sala entra nos dois, senão o gasto anotado pelo Claude tira o campo da sala. O `partesIguais()` espelha o
  `sharesGirando()`. O `specs/unidade/conta.test.mjs` compara os três com o app.
- **o código pessoal (`leitura.js`) só lê** e a resposta dele não leva link, código nem id de evento: quem tem o id grava
  na sala. Ele nunca vai pro registro (nem em mensagem de erro), e no KV só entra o sha-256.
- **o MCP só grava com `if-match`**, e nunca marca pagamento, mexe em pix, edita ou apaga: a IA erra.
- **`PARADO_MS` espelha o `PARADO_DIAS` do `app.js`.**
- **CORS não é segurança**: o Worker recusa origem de fora, mas curl passa (sem `Origin`). A segurança é o `tok`,
  a chave do painel e a assinatura da passkey.
- **`wrangler.toml` com `__KV_ID__` literal**: o `servidor.yml` troca na hora de subir. Não ponha o id real.

## testes: unidade pro que é de dentro, cenário pro que a pessoa sente

@../specs/CLAUDE.md

Aqui quem sente é quem recebe o aviso (ou não recebe) e o dono no painel. CORS, código HTTP, VAPID, DER, KV, TTL,
cota de fetch, secrets e a conta pura são teste de unidade. Bug corrigido ganha teste na camada mais baixa que
pegaria ele, quase sempre a unidade.

- `test/*.test.mjs` (`node --test`, sem dependência, uns 2 s): `inscricao` (CORS, pedido torto, o tok, a cota),
  `aviso` (o push vazio, a marca de 1 dia, o 404, a inscrição morta, o JWT VAPID), `cobranca` (as marcas do cron,
  os 50 fetch, o evento apagado, o saldo, o mêsversário), `digital` (a segurança da passkey) e `admin` (secrets,
  token, janela de leitura, resumo das visitas), `mcp` (o protocolo, os nomes, o centavo, dois anotando juntos, com o
  banco falso do site e as regras de verdade), `leitura` (o código pessoal: quem muda, o que fica guardado, o freio). Tabela de casos onde der.
- `test/_mundo.cjs`: o mundo de mentira dos dois tipos de teste: KV em memória (conta gravações), o `fetch` de
  mentira (Firebase, serviço de push, Google), as chaves VAPID e a conta de serviço de verdade (geradas uma vez),
  o `pede()` que chama `api.fetch` e guarda `this.resposta`, o `cron()`, o `instante("há 8 dias" | "2026-03-01")`
  e o celular com digital (uma passkey de mentira que assina com o WebCrypto). O `fetch` de verdade volta no fim:
  um `fetch` não previsto lança erro de propósito.
- `specs/features/*.feature` (`# language: pt`): só o que quem recebe o aviso ou o dono vê. `inscricao` (ninguém de
  fora liga o aviso, 5 aparelhos), `aviso` (quem é avisado), `cobranca` (quem a diva cobra e quando), `digital` (a
  lista volta) e `admin` (o painel e o botão de testar). O `npm run regras` da raiz barra palavra de implementação
  nelas (banco, tok, KV, cron, código HTTP…): precisou dela, o teste é de unidade.
  `mcp` (o que a pessoa vê na conversa com o Claude) e `codigo` (os meus eventos com o código pessoal).
- `specs/passos/*.cjs`: os passos. Vocabulário: `a Ana se inscreveu com o aparelho N`, `o aviso vai só para o
  aparelho N`, `o aviso da Ana chega nos aparelhos …`, `dá 19h`, e a tabela `os lançamentos do evento são:`
  (`id | tipo | valor | pagou | para | por | quando`). Reaproveite antes de criar passo. Passos que importam o
  `src/` usam `import()` dinâmico (o `.cjs` não importa módulo ES direto).
- Pra ver um teste de verdade falhar, quebre o `src/` de propósito (a TTL de uma marca, o limite de aparelhos) e
  confira que o teste certo cai. Sem isso ele pode estar passando por engano.

## comandos

```sh
npm ci                # cucumber e wrangler
npm test              # tudo: a unidade, depois o cucumber
npm run unidade       # só a unidade (test/*.test.mjs)
node --test test/cobranca.test.mjs                # um arquivo de unidade
npx cucumber-js specs/features/cobranca.feature   # uma feature
npx cucumber-js --name "mêsversário"              # cenários pelo nome
npx wrangler deploy   # NÃO: quem sobe é o servidor.yml
```

Subir é automático: mudou `servidor/**` na `main`, o `servidor.yml` roda `npm ci` + `npm test`, sobe o Worker e
confere o `/chave`. O CI (`tests.yml`) também roda `npm ci && npm test` aqui em todo PR.

## quando mexer no contrato com o site

Rota nova, campo novo ou mudança de formato mexe no `app.js` (o `postaApi`/`fetch(API …)`), no `sw.js` e, pro
painel, no `admin/admin.js`. O site e o Worker sobem em workflows diferentes e não ao mesmo tempo: **a mudança tem
que aceitar o app que já está no ar**, como as regras do banco.
