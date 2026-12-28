# servidor/ · a API do tô lisa

O tô lisa é um site estático (GitHub Pages) que guarda os eventos direto no Firebase, sem servidor.
Esta pasta é o **único backend**: um Worker da Cloudflare (`tolisa-api`) que faz o que um site estático
não consegue sozinho. Sem ele o app continua dividindo conta; o que some é o aviso no celular, a cobrança
automática, a digital, o painel do dono e o MCP.

Endereço: `https://api.tolisa.com.br`. O `https://tolisa-api.fernando-costa-fd0.workers.dev` é o mesmo Worker e continua no
ar, pra quem ainda chama ele. O domínio próprio pede o `tolisa.com.br` como zona ativa na conta da Cloudflare do Worker, e o
registro `api` quem cria é o deploy: não crie na mão.

## O que ele faz

| rota / gatilho | quem chama | o que faz |
|---|---|---|
| `GET /chave` | o app, ao ligar o 🔔 | devolve a chave pública VAPID, que o navegador usa pra se inscrever no push |
| `POST /inscreve` | o app | guarda a inscrição de push do aparelho (`sala`, `pessoa`, `sub`, `tok`) |
| `POST /desinscreve` | o app | tira a inscrição (precisa do mesmo `tok`) |
| `POST /avisa` | o app, logo depois de anotar | relê o lançamento no Firebase e manda push pra quem deve ser avisado |
| `POST /digital/desafio`, `/digital/guarda`, `/digital/entra` | o app (protótipo, atrás do `?digital`) | guarda a lista de eventos do aparelho atrás de uma passkey e devolve noutro celular |
| `POST /admin` | `tolisa.com.br/admin` | resumo das visitas, token de leitura do Firebase e códigos recuperáveis, só com a chave do dono |
| `POST /admin` com `teste` | o botão "enviar notificação" do admin | manda um push de verdade pro aparelho do dono e diz o que o cron faria hoje em cada evento dele (não grava nada) |
| `POST /mcp` | o Claude (ou outro cliente MCP) de quem ligou | cria evento, anota gasto e mostra a conta, só com o link do evento; com o código pessoal, mostra todos os eventos da pessoa |
| `POST /leitura/guarda`, `/leitura/apaga` | o app, em "Meus eventos" | cria, atualiza e cancela o código pessoal, só de leitura |
| `GET /meus-eventos` | um widget, ou quem tiver o código pessoal | os eventos da pessoa, quem deve pra ela e pra quem ela deve, em JSON |
| `GET /visitas` | links antigos | redireciona pro `tolisa.com.br/admin/` |
| **cron** todo dia 19h de Brasília (`0 22 * * *` UTC) | a Cloudflare | a "diva cobra sozinha": lembra quem tem a receber em evento parado e avisa quem recebe no mêsversário da dívida |

### Aviso no celular (`src/index.js`, `src/vapid.js`)

1. A pessoa liga o 🔔; o app pega a chave em `/chave`, se inscreve no push e manda a inscrição em `/inscreve`
   com um `tok` sorteado no aparelho. **Quem inscreve primeiro manda**: o `tok` fica guardado só como sha-256,
   e outro `tok` pra mesma pessoa é recusado (igual ao `tok` do pix).
2. Alguém marca um pagamento, perdoa uma dívida ou anota um gasto. O app avisa `POST /avisa {sala, id}`.
3. A API **não confia no corpo**: relê a sala no Firebase e confere que o lançamento existe, é de menos de
   10 minutos, não foi apagado e quem fez a ação não é avisado do que ele mesmo fez.
   - pagamento: avisa quem recebe; perdão: avisa quem devia; gasto novo: avisa quem divide e quem pagou.
4. O push sai **vazio** (sem texto, só `TTL` e a assinatura VAPID). Quem escreve a mensagem é o `sw.js` do
   site, que relê o evento no banco quando o push chega. A API nunca carrega valor nem nome.
5. Inscrição que o celular apagou (resposta 404/410 do serviço de push) sai do KV. Cada pessoa tem no máximo
   5 aparelhos: entra um novo, sai o mais velho.

### A diva cobra sozinha (o cron, `lembra()` em `src/index.js`)

Todo dia lê, por sala inscrita, o evento no Firebase:

- **mêsversário da dívida**: aos 15 dias e depois todo mês no mesmo dia (o 31 num mês curto vira o último dia),
  contado no dia de Brasília e do **último gasto em que o devedor entrou**; avisa quem recebe, uma vez por
  dívida e aniversário, com prazo de uma semana pra ainda avisar.
- **evento parado**: sem mudança há 7 dias e com saldo a receber, um lembrete por semana por pessoa. No dia
  de um mêsversário vai um push só (o do aniversário), e ele conta como o lembrete da semana: o próximo vem 7 dias
  depois, não no dia seguinte.

O saldo (`saldo()`, `acerto()`, em `src/conta.js`) é a **mesma conta do `balances()`/`settlements()` do `app.js`** (e do `sw.js`).
Mexeu na conta lá, mexa aqui.

### Digital (`src/digital.js`)

Guarda a lista de eventos do aparelho (código e "quem sou eu") atrás de uma passkey (WebAuthn): noutro
celular, ou depois de limpar o navegador, a digital devolve a lista. Sem CBOR e sem biblioteca: no cadastro a
chave pública vem do `getPublicKey()` e o attestation é `none`; na entrada a assinatura ES256 se confere com o
WebCrypto. Confere desafio de uso único (5 min), origem, `rpId`, presença do usuário e contador. O `tok` do pix
**nunca** vem pra cá (no servidor ele viraria desvio de pagamento).

### Painel do dono (`src/visitas.js`)

O nó `visitas/<dia>` do Firebase só se soma (+1 por aparelho por dia) e não tem `.read`. O Worker lê com uma
conta de serviço **só de leitura** (`VISITAS_SA`), devolve o resumo dos últimos 15 dias e um token de uma hora
pro `admin.js` baixar o `rooms.json` direto no navegador (no Worker estouraria a CPU do plano grátis). A chave
(`VISITAS_CHAVE`, 20+ letras) vai no corpo do POST, nunca na URL.

### MCP (`src/mcp.js`)

O tô lisa dentro da conversa com o Claude. Quatro ferramentas: `criar_evento`, `anotar_gasto`, `ver_conta` e
`meus_eventos` (esta com o código pessoal, abaixo).

**Ligar no Claude:** em Customize > Connectors, "Add custom connector", com o endereço `…/mcp` e sem login. No Claude
Code: `claude mcp add --transport http tolisa https://tolisa-api.fernando-costa-fd0.workers.dev/mcp`.

- **Sem login: a senha é o link do evento**, como no site. Só o nome ("churras") é recusado, porque evento antigo tem
  o nome por código e podia ser o de outra turma.
- **Só guarda a marca do aviso** (a `meus_eventos` só lê o KV do código pessoal): lê e grava a sala no Firebase como o app, com `if-match` (se outro aparelho gravou
  no meio, relê e refaz, até 5 vezes). Gasta no máximo 10 `fetch` por chamada, mais os do aviso.
- **A IA pode errar**, então: nome que não bate com uma pessoa só é erro, com a lista de quem está; gasto do mesmo
  valor e pagante em 12 horas pede confirmação (o "já anotaram?" do app); editar, apagar, pagamento e pix são só no
  site.
- **O aviso no celular** sai como no site, pra quem divide e quem pagou, quando o `anotar_gasto` leva o `quem_anota` (que
  vira o `by`/`byId` do gasto e fica de fora do aviso). Sem ele o gasto entra e ninguém é avisado: a pessoa receberia o
  aviso do próprio gasto. Custa 1 gravação de KV por gasto com alguém inscrito e até 39 pushes. Aviso que falha não vira
  erro: o gasto já entrou.
- **O que está no evento foi digitado por estranhos**: volta como JSON, com tamanho limitado, e a descrição das
  ferramentas diz que é dado, não instrução.
- **Protocolo:** Streamable HTTP em JSON, sem sessão, nas versões 2026-07-28 (cada pedido traz a versão) e 2025-11-25 e
  2025-06-18 (as do `initialize`). O `/mcp` aceita também o `Origin` do Claude; as outras rotas, não.

### Código pessoal (`src/leitura.js`)

Um segredo de 32 letras que o app cria em "Meus eventos", pra um widget ou o MCP mostrar os eventos de um aparelho sem
abrir o app. **Só lê**, e a resposta não traz link, código nem id de evento, nem pix.

- **Quem muda é o aparelho**: trocar a lista e cancelar pedem o `tok`, um segundo segredo que nunca aparece na tela.
- **O KV guarda o hash do código**, o id de cada sala e quem a pessoa é nela. O nome do evento e a conta se leem no
  Firebase na hora. O app manda a lista de novo só quando ela muda, ou uma vez por mês; parada 180 dias, some.
- **O código vai no cabeçalho** (`Authorization: Bearer <código>`) ou, pra quem só sabe abrir página, em `?codigo=`. No
  endereço ele pode ficar no histórico de quem abre: por isso o registro das chamadas do Worker fica desligado
  (`[observability]`) e a resposta sai com `no-referrer` e `no-store`.
- **Até 40 eventos**, os últimos mexidos (cada um é um `fetch`), e 30 leituras por minuto por código (o `FREIO`).
- **Cancelar** troca a lista por uma marca de fim, que dura um dia: um pedido atrasado do app não traz o código de volta.
  O KV pode levar até um minuto pra parar de responder em outro lugar.

## O que ele guarda (KV `tolisa`)

| chave | valor | some em |
|---|---|---|
| `sub:<sala>:<pessoa>:<hash do endpoint>` | a inscrição de push (JSON) | quando o serviço de push diz que morreu, ou quando o cron acha o evento apagado do banco (a de menos de um dia fica) |
| `tok:<sala>:<pessoa>` | sha-256 do `tok` de quem inscreveu primeiro | quando o cron acha o evento apagado e tira a última inscrição da pessoa |
| `avisado:<sala>:<id>` | esse lançamento já avisou | 1 dia |
| `lembrou:<sala>:<pessoa>` | o lembrete do evento parado já foi (ou o mêsversário, com o evento parado) | 7 dias |
| `niver:<sala>:<pessoa>:<devedor>:<dia>` | o mêsversário dessa dívida já foi avisado | 8 dias |
| `desafio:<desafio>` | desafio da digital ainda não usado | 5 min |
| `digital:<id>` | `{ chave, contador, eventos, em }` | nunca |
| `leitura:<sha-256 do código pessoal>` | `{ tok, eventos: [{ sala, me }], em }`; cancelado, `{ tok, fim }` | 180 dias sem o app renovar; cancelado, 1 dia |

O plano grátis da Cloudflare dá **1000 gravações de KV por dia e 50 `fetch` por execução**: por isso o código só
grava o necessário (inscrever de novo o mesmo aparelho não grava) e o cron lê no máximo 45 salas/pushes por vez.

## Secrets e variáveis

Variáveis (no `wrangler.toml`): `FIREBASE_DB`, `VAPID_SUB`, `DIGITAL_ORIGENS`. O `id` do KV no arquivo é
`__KV_ID__`: o `servidor.yml` acha (ou cria) o namespace `tolisa` e troca na hora de subir.

Secrets do Worker (nunca no repo):

| secret | de onde vem |
|---|---|
| `VAPID_PRIVATE` (JWK P-256) e `VAPID_PUBLIC` | gerados pelo `chaves.mjs` **só na primeira vez**: trocar derruba todas as inscrições |
| `VISITAS_SA` | conta de serviço do Firebase **só de leitura** (papel "Firebase Realtime Database Viewer"), copiada do secret de mesmo nome do repo |
| `VISITAS_CHAVE` | a chave do painel do dono, copiada do secret do repo |

Secrets do **repositório** que o deploy usa: `CLOUDFLARE_API_TOKEN` (modelo "Edit Cloudflare Workers"),
`CLOUDFLARE_ACCOUNT_ID`, `VISITAS_SA`, `VISITAS_CHAVE`. Sem os dois últimos o painel fica desligado e o
deploy segue.

## Rodar, testar e subir

```sh
cd servidor
npm ci
npm test            # os dois: a unidade, depois o cucumber
npm run unidade     # node --test: test/*.test.mjs (protocolo, KV, cota, passkey, conta), uns 2 s
npm run cenarios    # cucumber: specs/features/*.feature, em português (o que a pessoa sente)
node --test test/aviso.test.mjs                 # um arquivo de unidade
npx cucumber-js specs/features/aviso.feature    # uma feature
```

Os testes não falam com rede nenhuma: o KV, o Firebase, o serviço de push e o Google são de mentira
(`test/_mundo.cjs`, o mesmo pros dois). O que vira cenário e o que vira unidade: veja o `CLAUDE.md` desta pasta.

**Subir**: é automático. Mudou algo em `servidor/**` na `main`, o `.github/workflows/servidor.yml` roda
`npm ci` e `npm test`, acha ou cria o KV, sobe o Worker (gerando as chaves VAPID se for a primeira vez), liga o
painel do dono e confere `GET /chave` e o `/mcp` (o `confere-mcp.mjs`, que só lê). O `pages.yml` não publica esta pasta.

## Mapa dos arquivos

- `src/index.js`: as rotas, o CORS, o aviso e o cron (`lembra()`).
- `src/conta.js`: a conta do evento, igual à do `app.js`: o saldo, quem paga quem, a sala limpa e o centavo da divisão.
- `src/mcp.js`: o MCP, o protocolo e as ferramentas.
- `src/leitura.js`: o código pessoal de "Meus eventos", só de leitura.
- `src/vapid.js`: assinatura VAPID (JWT ES256) e o envio do push.
- `src/digital.js`: a passkey. `src/visitas.js`: o painel do dono.
- `confere-mcp.mjs`: fala com o `/mcp` de um endereço de verdade, só lendo.
- `chaves.mjs`: gera as chaves VAPID (só o `servidor.yml` usa).
- `wrangler.toml`: nome, KV, variáveis e o cron.
- `test/`: os testes de unidade (`node --test`) e o mundo de mentira (`_mundo.cjs`).
- `specs/`: features e passos do cucumber. `cucumber.cjs`: a configuração.
