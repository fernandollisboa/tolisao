# tô lisa · revisão de segurança (só leitura)

Escopo: `database.rules.json`, `app.js`, `sw.js`, `index.html` e páginas irmãs, `admin/`, `mesa/`, `servidor/src/*.js`,
`.github/workflows/*` e `.github/scripts/*`. Nada foi executado contra o Firebase nem contra a API de produção; tudo
abaixo sai da leitura do código. O que não deu pra confirmar está marcado **suspeita**.

Modelo de ameaça: o código no `?evento=` é a senha; o id da sala é `sha256(código)` sem sal; quem tem o link lê e
escreve tudo do evento.

---

## Resumo por severidade

| # | achado | sev. | prob. real | correção barata? |
|---|---|---|---|---|
| 1 | quem tem o link adultera gasto **em silêncio** (mesmo id, outro pagante/valor) ou apaga tudo sem rastro; o merge propaga pra todos os aparelhos | **alta** | baixa | sim: merge com "local vence" pro gasto já visto + alarme de adulteração |
| 2 | "quem cadastra primeiro manda" no pix: um participante cadastra a chave **dele** no nome de quem ainda não cadastrou | **média** (impacto alto) | baixa | parcial: aviso no pagar ("confira o nome no banco") |
| 3 | DoS de custo/cota **sem link**: `fotos/` 400 KB em qualquer id, `pix/.../tok` sem limite de tamanho, `shares` sem limite de chaves, sala em qualquer id; a limpeza não pega órfão | **média** | baixa | sim: 3 linhas de regra + órfãos na limpeza + alerta de orçamento |
| 4 | o beacon do Cloudflare roda na origem do app **sem SRI** e lê o localStorage (todos os `tok` do pix e códigos) | **média** (impacto alto) | muito baixa | sim: URL versionada + `integrity`, ou tirar o beacon |
| 5 | código de 6 letras (≈2^30,8) se acha **online** testando o banco; o hash não ajuda contra isso | **média/baixa** | baixa | sim: `sorteia(8)` |
| 6 | o token de 1 h do admin lê o banco **inteiro**, inclusive `pix/*/tok`: vazou = troca de chave pix em massa | **baixa** (impacto crítico) | muito baixa | média: confirmar que a VISITAS_SA não escreve; idealmente token que não leia `pix` |
| 7 | `CLOUDFLARE_API_TOKEN` no `env` do job inteiro do `servidor.yml`, presente no `npm ci`/`npm test` (postinstall de deps) | **baixa** | muito baixa | sim: mover o `env` pros passos do deploy |
| 8 | cota do KV (1000 gravações/dia) se esgota com ~1000 `curl` no `/digital/desafio` (sem auth, sem limite): o aviso no celular cai o dia todo | **baixa** | baixa | sim: desligar `/digital/*` no servidor enquanto é protótipo, ou rate limit |
| 9 | push pra **qualquer** URL https (`limpaSub`): SSRF cego e gasto do teto de `fetch` | **baixa** | baixa | sim: lista de hosts de push |
| 10 | squat do `tok` do aviso: quem tem o link inscreve primeiro por todo mundo e o aviso de cada pessoa trava | **baixa** | baixa | não precisa (inerente) |
| 11 | aviso de privacidade promete o que a arquitetura não garante ("ninguém some com conta sem deixar rastro"); dados órfãos e o `digital:` do KV fora do prazo dos 2 anos; aviso ainda sem link no app | **média (LGPD)** | — | sim: texto + link + limpeza de órfãos |
| 12 | CSP: `connect-src https://*.firebaseio.com` aceita **qualquer** banco Firebase (canal de exfiltração se um dia houver XSS); sem `frame-ancestors` (meta não suporta) | **informativa** | — | sim: host exato |
| 13 | XSS | **nenhum achado** | — | — |
| 14 | `sw.js`, `admin/`, `mesa/`, workflows (pinagem, permissões, `pull_request_target`) | **ok** | — | — |

Veredito de arquitetura no fim (seção "a arquitetura aguenta?").

---

## 1. Adulteração silenciosa e apagamento em massa por quem tem o link — ALTA (prob. baixa)

**Evidência**

- `database.rules.json:5-6`: `rooms/$room` tem `.read: true` e `.write: true`. O `.validate` da linha 7 não roda num
  `DELETE` (validação do Firebase ignora `newData == null`), então `DELETE /rooms/<id>.json` apaga a sala. Um `PUT`
  com `{v:2, updatedAt:1}` também zera tudo, passando no `.validate`.
- `app.js:422-423`: `merge()` monta `people` e `expenses` com `new Map([...byId(a.x), ...byId(b.x)])`. No `sync()`
  (`app.js:593`) a chamada é `merge(state, remote)`: **o banco vence** pro mesmo id.
- `app.js:384`: `deleted` é a união dos dois lados ("exclusões vencem"): um id em `deleted` no banco some de
  todo aparelho na próxima sincronização, e a cópia local (`cacheSave()`, `app.js:595`) passa a refletir isso.
- `app.js:3507-3520`: o "trazer de volta" só aparece quando a sala inteira sumiu (`notFound`). Apagamento por
  `deleted` ou sala esvaziada por `PUT` não tem volta.
- A edição legítima nunca muda gasto no lugar: `apagaItem()` (`app.js:4423-4436`) apaga e cria outro id, e registra
  em `gone`. Mas `gone` é só convenção do cliente: um `PUT` feito à mão pode não escrever nada em `gone`, e aí a
  lista de apagados (`app.js:2429-2456`) não mostra nada.

**Ataque (participante mal-intencionado, ou alguém que pegou o link no grupo do zap)**

1. `curl https://<db>/rooms/<sha256(código)>.json > sala.json`.
2. Troca o `payer` dos gastos da Ana pelo id dele, **mantendo os mesmos `id`** (ou sobe o `amount` de um gasto
   que ele pagou). Não mexe em `gone`.
3. `curl -X PUT -d @sala.json …`. Em poucos segundos todo aparelho aberto baixa, o `merge` deixa o banco vencer,
   e o "falta pagar" passa a mandar dinheiro pra ele, com a chave pix **dele** ao lado. Nenhuma etiqueta "mudou"
   aparece (`tagMudou` depende de `gone`, `app.js:1698`).
4. Variante destrutiva: põe todos os ids em `deleted` e esvazia `gone`. Todo mundo perde a conta, sem rastro.

**Probabilidade**: baixa. Precisa de alguém do rolê com má-fé e saber usar `curl`/DevTools. O ganho é a conta do
bar. Mas é o único caminho em que **dinheiro vai pra pessoa errada sem nenhuma pista na tela**.

**Correção barata (cliente, sem mudar regra nem formato)**

- No `merge()`, gasto é imutável: pra um id que o aparelho já tinha, **o local vence**
  (`new Map([...byId(b.expenses), ...byId(a.expenses)])`). Como o app nunca edita gasto no lugar, nada legítimo
  muda; e como o `merged` difere do `remote`, o próprio `sync()` regrava a versão certa no banco (cura sozinho).
  Pessoas continuam com o banco vencendo (renomear é legítimo). Antes: conferir que nenhuma versão antiga do app
  editava no lugar (o histórico do repo é curto; **suspeita** de que não).
- Alarme: id que o aparelho tinha vivo e chega em `deleted` **sem** entrada em `gone` → toast "um gasto sumiu sem
  rastro" e guardar a cópia anterior (o `snapshot` já existe) com um "desfazer".
- Corrigir o aviso de privacidade (ver 11): a lista de apagados é cortesia do app, não garantia.

**Correção estrutural (só se aparecer abuso)**: guardar `expenses` como mapa por id (`expenses/<id>`) com
`.write: "!data.exists()"` (só acrescenta) e apagamento por lápide também só-acrescenta. Exige migração do formato e
convivência com o app no ar (regra nova aceitando os dois formatos por um tempo). Custo médio; não justifica hoje.

---

## 2. Pix: quem cadastra primeiro manda — MÉDIA (impacto alto, prob. baixa)

**Evidência**

- `database.rules.json:65`: `.write` de `pix/$room/$person` é
  `!data.exists() || data.child('key').val() === '' || tok igual`. Não há vínculo entre a **pessoa** e o aparelho.
- `app.js:3465-3475`: "Quem é você?" lista todo mundo; qualquer aparelho escolhe ser a Ana. `savePix()`
  (`app.js:1158-1177`) grava pra `me`. Pela REST dá pra gravar pra qualquer `pid` sem nem passar pela tela.
- `app.js:1245`: apagar grava chave vazia, e aí "qualquer aparelho cadastra de novo".
- O `tok` em si é bom: 32 letras do `crypto.getRandomValues` (`app.js:73-75`, ~165 bits; o `b % 36` dá um viés
  desprezível), sem `.read` (só `key` tem `.read`, `database.rules.json:67`), e as regras não deixam consulta nem
  `shallow` no nó. **Não dá pra roubar o tok pelo banco**; dá pra **chegar antes**.
- O BR Code põe no campo 59 o nome do evento (`app.js:1269-1289`), não o titular real.

**Ataque**: o Zé abre o link, escolhe "sou Ana" antes da Ana cadastrar a chave, cadastra a dele. Quem paga a Ana
vê "pix de Ana: <chave do Zé>". A Ana, quando tenta, vê "cadastrada em outro aparelho: só ele troca"
(`app.js:3501`) e não consegue tirar. Variante: esperar a Ana apagar a chave (key `''`) e cadastrar na janela.

**Mitigação que já existe**: o app do banco mostra o **nome real do titular** antes de confirmar; a Ana percebe
que a chave dela "foi cadastrada em outro aparelho".

**Correção barata**: no cartão de pagar/copiar pix, uma linha "confira no banco: tem que aparecer o nome de
<Ana>"; e, quando a chave da pessoa for "de outro aparelho" **e** o aparelho atual já foi essa pessoa antes nesse
evento, oferecer "não é minha" que grava um aviso visível pra todos (bandeira de contestação). Prender pessoa a
aparelho de verdade exigiria identidade (ver arquitetura), e não compensa.

---

## 3. DoS de custo/cota sem precisar de link — MÉDIA (prob. baixa)

**Evidência**

- `database.rules.json:73-78`: `fotos/$room` aceita string de até 400 000 caracteres em **qualquer** id de 64 hex,
  exista a sala ou não.
- `database.rules.json:68`: `pix/.../tok` é `newData.isString()`, **sem tamanho** (até o teto do Firebase, 10 MB
  por string). `key` tem 80.
- `database.rules.json:35-37`: `shares/$p` aceita **quantas chaves quiser** (só confere o formato de cada uma).
  `among` vai até 100 e `expenses` até 9999, então uma sala sozinha já passa de dezenas de MB.
- `database.rules.json:7`: sala nova em qualquer id hex. Sem `.read` em `rooms`, ninguém de fora enxerga, mas o
  armazenamento conta.
- `.github/scripts/limpeza.mjs:39-61`: a limpeza só parte de `rooms.json`; `fotos/` e `pix/` sem sala nunca saem.
  E ela, como o `admin.js:169`, baixa o `rooms.json` inteiro: lixo de centenas de MB derruba as duas.
- `visitas/$dia` (`database.rules.json:80-85`): +1 sem limite de vezes, e o regex aceita `2099-19-39`. Só infla número.

**Ataque**: um laço de `curl -X PUT …/fotos/<hex aleatório>.json` com 400 KB: ~2 500 pedidos = 1 GB. Ou um único
`PUT` de sala com `shares` gigante (o REST aceita escrita de até 256 MB).

**Impacto**: no plano Spark o teto é 1 GB guardado e 10 GB/mês baixados. **Suspeita** (não confirmei a política
atual): estourar o armazenamento no Spark bloqueia gravação, o que derruba o app pra todo mundo. No Blaze vira conta
(US$ 5/GB/mês). Não sei em qual plano o projeto está.

**Correção barata**

- `tok`: `newData.isString() && newData.val().length <= 64` (o app grava 32: `sorteia(32)` e o hex de 32 do PRF,
  `app.js:1220` e `4109-4112`). Não use regex de formato sem conferir o formato dos `tok` antigos.
- `fotos/$room` e `pix/$room`: somar `root.child('rooms/' + $room).exists()` (o app cria a sala antes da foto e do
  pix; `enterRoom` faz `apiPut` antes de abrir, `app.js:3633-3637`). Não impede o atacante de criar sala antes, mas
  tira o caminho de um pedido só.
- `limpeza.mjs`: listar `fotos.json?shallow=true` e `pix.json?shallow=true` com a conta de serviço e apagar o que
  não tem sala; logar o tamanho total (ajuda a ver abuso).
- Alerta de uso/orçamento no console do Firebase/GCP. Limite de tamanho por sala não existe em regra de RTDB.

---

## 4. Script de terceiro na origem do app, sem SRI — MÉDIA (impacto alto, prob. muito baixa)

**Evidência**: `index.html:101` carrega `https://static.cloudflareinsights.com/beacon.min.js` sem `integrity`;
a CSP (`index.html:8`) libera o host. Ele roda em `tolisa.com.br`, com acesso ao localStorage: `tolisa:<sala>`
guarda `pixTokens`, `pushTok` e o `code` de cada evento (`app.js:115-123`).

**Ataque**: comprometimento (ou erro) na CDN da Cloudflare serve um beacon que lê o localStorage e manda pra fora
(o `connect-src` já libera `cloudflareinsights.com`). Com os `tok`, troca a chave pix de todo mundo que cadastrou.

**Sobre o `?evento=`**: o beacon recebe a URL inteira (o aviso de privacidade já diz). O painel que o
`analytics.mjs` lê agrupa por `requestPath` (`.github/scripts/analytics.mjs:17`), sem a query, então os códigos
**provavelmente** não aparecem no dashboard (**suspeita**: não confirmei o que a Cloudflare guarda do campo).
Risco: a Cloudflare (operadora) vê todos os códigos. Aceitável, já aceito pelo dono.

**Correção barata**: usar a URL versionada do beacon com `integrity="sha512-…" crossorigin="anonymous"` (é o que o
snippet injetado pela própria Cloudflare usa; confira a URL e o hash atuais) e incluir no `_regras.cjs`; ou tirar o
beacon e ficar com o `visitas/` que já existe.

---

## 5. Entropia do código do evento — MÉDIA/BAIXA

**Evidência**: `codigoNovo()` (`app.js:3565-3570`): `sorteia(6)` com ao menos um número e uma letra:
36⁶ − 26⁶ − 10⁶ = **1 866 866 560 ≈ 2^30,8**. Os formatos antigos: só o nome (`churras`, adivinhável por
dicionário, e o próprio app oferece "abrir esse mesmo", `app.js:3578`), `nome-xxxxxx` (mesma entropia + o nome),
e 8/10 sorteados (melhores). O comentário em `app.js:3558` ainda fala em "os 10 de agora": está desatualizado.

**Offline** (com o hash na mão): `sha256` sem sal de 2^31 entradas é minutos de CPU; o `specs/acha-codigo.cjs` faz
exatamente isso. Mas o hash só vaza pra quem já lê tudo (dono, conta de serviço, KV `sub:<sala>` do Worker,
Firebase). Não é o vetor relevante.

**Online** (o vetor real): `GET /rooms/<sha256(palpite)>.json` responde `null` ou a sala. Não há listagem
(`.read` não sobe pra `rooms`, conferido também pelo `_regras.cjs`), mas não há limite de taxa.
Com N eventos vivos, cada acerto custa ~1,87·10⁹/N pedidos. Com N = 1 000: ~1,9 milhão de pedidos por evento
achado, umas 2–3 h a 200 pedidos/s. Quem paga a banda é o dono (cada resposta `null` + cabeçalhos, algo como
0,5–2 KB: ~1–4 GB por evento achado, perto do teto mensal do Spark; **estimativa**). O prêmio: nomes, chaves pix
(CPF/celular), foto da conta e poder de escrita (achado 1).

**Correção barata**: `sorteia(8)` no `codigoNovo()` (36⁸ ≈ 2,6·10¹² úteis: ~1 400× mais caro; 2,6·10⁹ pedidos
por acerto com N = 1 000) e ajustar o `pareceLink()` pra aceitar 6 e 8. O link cresce 2 letras. O dono já
encurtou de 10 pra 6 de propósito: 8 é o meio-termo. Os eventos só-nome envelhecem e a limpeza dos 2 anos leva.

---

## 6. Token do painel lê tudo, inclusive o `tok` do pix — BAIXA (impacto crítico, prob. muito baixa)

**Evidência**: `servidor/src/visitas.js:174-183` devolve ao navegador um access token OAuth da `VISITAS_SA`
(escopo `firebase.database`, 1 h). Token de conta de serviço **passa por cima das regras**: lê `pix/*/*/tok`.
O `admin.js` só baixa `rooms.json` (`admin/admin.js:169`) e guarda o token só em memória (`admin.js:40`), escreve
tudo com `textContent` (`admin.js:4, 12`), e a página tem CSP estrita e `referrer: no-referrer`
(`admin/index.html:7,10`). A chave do painel é comparada por hash em tempo constante
(`visitas.js:69-77`), tem 20+ letras e 800 ms de atraso no erro: força bruta é inviável.

**Ataque**: extensão maliciosa no navegador do dono (ou XSS futuro no admin) pega o token → baixa `pix.json`
inteiro com os `tok` → regrava a chave pix de **todo mundo** pela REST pública, usando os `tok` certos.

**Correção**: (a) **confirmar** que o papel "Firebase Realtime Database Viewer" realmente não escreve
(**suspeita** não verificada): um `PUT` de teste com o token num caminho de teste deve dar 401/403; (b) a médio
prazo, não entregar token de leitura total ao navegador: o Worker cunha um custom token do Firebase Auth com
`uid: 'dono'` e a regra `rooms: .read: "auth.uid === 'dono'"` (exige mexer no `_regras.cjs`, que hoje proíbe
`.read` em `rooms`), e o `pix` fica fora do alcance do painel.

---

## 7. Cadeia de suprimentos no CI — BAIXA

**Bom**: todas as actions pinadas por SHA com comentário de versão; `permissions` mínimas por workflow
(`contents: read`; `pages: write`/`id-token: write` só no `pages.yml`; `contents: write` só no `release.yml`);
**nenhum** `pull_request_target`; PR de fork roda sem secrets; `FIREBASE_SA` só aparece em `regras.yml` e
`limpeza.yml`, que rodam `node` puro **sem `npm ci`** (nenhuma dependência de terceiro vê a chave de admin);
`VISITAS_*` só no passo que precisa; o dependabot cuida das actions. A limpeza desiste se for apagar mais da metade
(`limpeza.mjs:50-51`) e só apaga de verdade no agendamento ou marcando a caixa.

**Problema**: `.github/workflows/servidor.yml:24-27` põe `CLOUDFLARE_API_TOKEN` no `env` do **job**, então ele
está no ambiente do `npm ci` (linha 35; `wrangler` puxa `esbuild`/`workerd`, com scripts de instalação) e do
`npm test` (linha 36). Uma dependência envenenada leva o token "Edit Workers", sobe um Worker que lê a `VISITAS_SA`
(que lê os `tok` do pix): mesma cadeia do achado 6.

**Correção**: tirar o `env` do job e pôr só nos passos "Acha o KV", "Sobe o Worker" e "Liga o painel".

**Informativo**: o `regras.yml` publica sozinho o que entra na `main`, e o `CLAUDE.md` autoriza agente a mergear.
O `_regras.cjs` já barra o pior (`.read` em `rooms`/`pix`), o que é bom. Se quiser uma trava humana barata:
`CODEOWNERS` com revisão obrigatória em `database.rules.json`, `.github/**` e `servidor/**`, ou um *environment*
com aprovação pro `FIREBASE_SA`.

---

## 8. Cota do KV esgotável sem autenticação — BAIXA

**Evidência**: `servidor/src/digital.js:144-148`: `POST /digital/desafio` grava no KV a cada chamada, sem nada
exigido. O plano grátis dá 1 000 gravações/dia (`servidor/CLAUDE.md`). O `/inscreve` também grava (tok + sub) e
lista o KV (`index.js:120-145`), e listagens também têm cota diária.

**Ataque**: ~1 000 `curl` no `/digital/desafio`. O resto do dia, `put` falha: `/avisa` dá 500 antes de mandar
(`index.js:194`), o cron não grava marca e pula a sala (`index.js:410-413`): o aviso no celular some pra todos.

**Correção**: a digital é protótipo atrás de `?digital` no app, mas a rota está sempre ligada no Worker: desligar
por variável até lançar. Depois, desafio sem estado (HMAC de um segredo + hora, conferido na volta) ou o rate limit
nativo de Workers por IP.

---

## 9. Push pra qualquer URL — BAIXA

**Evidência**: `index.js:91-104` (`limpaSub`) só exige `https:`; `vapid.js:71-81` faz `POST` vazio com JWT VAPID
pro endpoint. Quem inscreve com `https://alvo.qualquer/` faz o Worker bater lá a cada aviso/cron (SSRF cego, sem
corpo, de IP da Cloudflare) e gasta o teto de 45 `fetch` do cron.

**Correção**: aceitar só hosts de push conhecidos (`fcm.googleapis.com`, `updates.push.services.mozilla.com`,
`*.notify.windows.com`, `web.push.apple.com`).

Outros pontos do Worker, ok ou menores: `corpo()` lê o corpo inteiro antes de medir (`index.js:79-81`; olhar o
`Content-Length` antes); CORS bem feito e corretamente tratado como não-segurança; ids passam por regex antes de
virar chave de KV; `/avisa` relê o banco e não confia no corpo; o push vai vazio. Na digital: desafio de uso único
com prazo, origem, hash do `rpId`, presença e contador conferidos; só não exige o bit de **verificação** (UV,
`digital.js:122` confere só UP): "digital" não garante biometria. Informativo.

## 10. Squat do `tok` do aviso — BAIXA

`index.js:119-128`: o primeiro `tok` por `(sala, pessoa)` manda, e só sai quando a sala some do banco
(`index.js:351-357`). Quem tem o link inscreve por todo mundo e o 🔔 de cada um dá 403. Inerente ao modelo e de
baixo impacto; não vale código.

---

## 11. LGPD e o aviso de privacidade — MÉDIA (conformidade)

- **Dados expostos a quem tem o link**: nomes, gastos, chave pix (CPF/celular/e-mail; `pix/.../key` com
  `.read: true`, `database.rules.json:67`) e foto da conta (pode ter CPF na nota; o aviso já diz pra cortar). O app
  pede confirmação explícita antes de publicar CPF (`app.js:1174-1176`) e não lembra CPF pra outros eventos: bom.
- **A chave pix continua legível depois que a pessoa sai do evento**: tirar alguém da turma não apaga
  `pix/<sala>/<pessoa>` (quem tem id da sala + id da pessoa ainda lê).
- **Promessa que não se sustenta**: o aviso diz que o apagado "continua na lista de apagados (os últimos 50), pra
  ninguém sumir com conta sem deixar rastro". Pela REST some sem rastro (achado 1). Reescrever como "no app, …".
- **Prazo de 2 anos**: vale só pra sala com `updatedAt` válido (`limpeza.mjs:45-48`). Órfãos de `fotos/` e `pix/`
  ficam pra sempre; quem tem o link pode pôr `updatedAt` no futuro e o evento nunca vence (ou no passado, e a
  limpeza apaga o evento dos outros no dia 3). O `digital:<id>` do KV fica "até pedir" (o aviso diz isso; ok).
- **Aviso sem link no app** (#398, `admin/privacidade/`): a LGPD pede informação acessível. Ligar no pé da nota.
- **Informativo**: as fotos de conta reais em `specs/contas/` estão no repo público (o `pages.yml` não publica,
  mas o GitHub mostra). Não vi dado de terceiro nos gabaritos; elas expõem lugar e data do dono. Decisão dele.

## 12. CSP e cabeçalhos — INFORMATIVA

- Todas as páginas têm CSP em `<meta>` (index, admin, privacidade, mesa, semverba, sextou, fiado, pago, quitado,
  c/h, c/i, c/j). O `index.html` não tem `'unsafe-inline'` em script (o inline entra por sha256); tem em `style`
  (precisa, por causa dos `style=` gerados), o que só pesa se houver injeção de HTML.
- `connect-src https://*.firebaseio.com` (`index.html:8`, `admin/index.html:7`) libera **qualquer** banco
  Firebase, inclusive um do atacante: se um dia escapar um XSS, é por ali que o `tok` sai. Trocar pelo host exato
  (`https://racha-77bc7-default-rtdb.firebaseio.com`), ajustando o `specs/_regras.cjs:18` e o `_serve.cjs`.
- `frame-ancestors` não funciona em `<meta>` e o GitHub Pages não deixa pôr cabeçalho: clickjacking possível,
  baixo valor (precisa do código). Se o domínio passa pela Cloudflare (não confirmei), dá pra pôr cabeçalhos
  (`frame-ancestors`, HSTS) por Transform Rule de graça; senão, um `if (top !== self)` no `app.js`.
- Sem `<meta name="referrer">` no `index.html`; o padrão do navegador (`strict-origin-when-cross-origin`) já não
  manda o `?evento=` pra fora. Ok.

## 13. XSS — nenhum achado

Varri as 272 interpolações `${…}` do `app.js` e as 34 escritas em `innerHTML`/`insertAdjacentHTML`/`outerHTML`.
Tudo que vem do banco ou da URL e vai pra HTML passa por `esc()` (`app.js:77-78`, cobre `& < > " '`) ou por
`nomeHtml()`/`autorHtml()` (`app.js:868, 882`), e os ids que entram em atributo passam por `okId` no `clean()`
(`app.js:290, 301-366`). Pontos que conferi um a um: `ask()`/`askText()` recebem HTML e todos os chamadores
escapam (`app.js:3986, 4564, 4683, 3484`); a foto só entra em `src` se casar
`^data:image/jpeg;base64,[A-Za-z0-9+/=]+$` no cliente (`app.js:2536-2541`) e na regra; a chave pix passa por
`validPixKey()` na leitura (`app.js:1104-1108`) e por `esc()` na tela; `toast()` usa `textContent`
(`app.js:6006-6008`); `href` só com `SITE` + `encodeURIComponent` (sem `javascript:` possível); o BR Code limpa o
nome (`app.js:1270-1277`). `mesa.js` usa `textContent`; o `sw.js` escreve notificação em texto puro; o
`admin.js` só usa `textContent`. Limite da revisão: por amostragem guiada, não prova formal.

## 14. Service worker — OK

`sw.js:16`: só intercepta `GET` da própria origem; Firebase e API passam direto, nada do banco fica em cache. Escopo
é a raiz do site. O `novidade()` só aceita banco `https://<x>.firebaseio.com` e ids no formato (`sw.js:77`).

---

## A arquitetura aguenta? (sem auth, link como senha)

**Sim, pra o que o app é.** O link-senha é o modelo certo pra "sem cadastro": o segredo está forte o bastante
(com 8 letras, fica folgado), as regras já fecham listagem, formato e tamanho de texto, e o cliente trata o banco
como hostil. Os riscos reais que sobram **não se resolvem com mais autenticação**, porque o atacante relevante é
quem **tem** o link:

- **Firebase Auth anônimo**: dá um uid por aparelho, que substituiria o `tok` (já faz o mesmo papel) e permitiria
  regra "só o autor muda o próprio gasto". Mas qualquer um gera uid anônimo à vontade, então não freia abuso de
  custo; exige renovar token de hora em hora pela REST e muda todas as regras com o app no ar. **Não compensa.**
- **App Check**: o provedor web é o reCAPTCHA (script do Google na página, contra a regra de sem dependência, CSP
  e privacidade). Freia script de força bruta e lixo, mas não o participante de má-fé. **Só se houver abuso
  medido** (aí vale).
- **Escrita pelo Worker**: daria limite de taxa, registro de quem fez o quê e livro só-acrescenta de verdade. Custa
  reescrever o sync, as cotas do plano grátis (o poll de cada aparelho passaria a bater no Worker) e a convivência
  com o app no ar. **Não justifica agora.**

**O que justifica, em ordem de custo/benefício**: (1) merge com gasto imutável + alarme de sumiço (achado 1);
(2) as três linhas de regra + limpeza de órfãos + alerta de orçamento (achado 3); (3) SRI no beacon ou tirar
(achado 4); (4) `sorteia(8)` (achado 5); (5) `env` do Cloudflare só nos passos do deploy (achado 7); (6) desligar
`/digital/*` no servidor até lançar (achado 8); (7) host exato no `connect-src` (achado 12); (8) consertar o texto e
linkar o aviso de privacidade (achado 11). Nada disso pede dependência nova nem mudança de formato no banco.
