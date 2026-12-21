# Revisão 3: performance em runtime e rede (celular barato, 3G ruim, bar)

Recorte: sync com o banco, escrita, render, algoritmos, carregamento, service worker, animações, timers e vazamentos, localStorage.
Só leitura no repo (nada editado; `git status` limpo). Firebase e API de produção **não** foram acessados.

## Como medi

Scripts em `/tmp/claude-0/s/150358011886/scratchpad/bench/`:

- `bench.cjs`: sobe o site com `specs/_serve.cjs` + `specs/_banco.cjs` (banco falso), monta uma sala sintética (N pessoas, M gastos, 1 em cada 10 é pagamento, `among` de 2 a N pessoas, descrição de ~35 letras), põe a gaveta do aparelho como "sou a Pessoa 0", instrumenta o `render()` numa **cópia** do `app.js` servida pelo `page.route` (o arquivo do repo não muda) e mede com o Chromium headless do Playwright, viewport 390×844, DPR 2. CPU lenta pelo CDP `Emulation.setCPUThrottlingRate` 6× (aproximação de Android barato; é aproximação, não aparelho de verdade). Modos: `render` (tempo do render, long tasks, nós DOM), `perfil` (CPU profile por função), `leak` (polls acelerados), `ocioso` (custo do main thread parado). `--firebase` faz o banco falso se comportar como o Firebase: lista/objeto vazio não se guarda.
- `sw.cjs`: proxy com atraso na frente do site, registra o `sw.js`, enche o cache e mede quanto a nota leva pra aparecer com a rede travada. Variantes do `sw.js` são servidas pelo proxy (o arquivo do repo não muda).
- `carga.cjs`: primeira visita por link de evento (sem SW, cache vazio), proxy com gzip (o Pages comprime texto), presets do DevTools **Fast 3G** (562 ms RTT, 1,6 Mbps) e **Slow 3G** (2000 ms RTT, 400 kbps), CPU 6×. Variante `--html` reescreve o `index.html` no proxy (tema.js em linha, scripts com `defer` no `<head>`), `--semdiva` troca a diva por 4 KB.

Os servidores e navegadores dos scripts fecham no fim; nenhum processo ficou rodando.

Tamanho das salas sintéticas (JSON cru → gzip): 5p/30g = 4,8 KB → 0,8 KB; 10p/100g = 16,3 KB → 2,4 KB; 30p/300g = 62,7 KB → 10 KB.

---

## Resumo (o que vale mexer, em ordem)

| # | achado | sev. | esf. | medido/estimado |
|---|---|---|---|---|
| 1 | Sala sem nada apagado é **regravada inteira a cada poll** (PUT a cada 6 s), e o PUT devolve a sala de novo | **alta** | P | medido no banco falso com a semântica do Firebase; confirmar em produção |
| 2 | Natal (padrão de 1º/nov a 6/jan) e o "tudo quite" (neon) deixam o **main thread ~50% ocupado parado**, a noite toda | **alta** | P–M | medido: 552 ms/s e 513 ms/s com CPU 6× (papel com dívida: 5 ms/s) |
| 3 | `sw.js`: rede primeiro com prazo de 3 s **por arquivo, em série**: com a rede travada a nota leva **12 s** pra sair do cache | **alta** | P | medido: 12,1 s → 3,1 s (cache-first nos `?v=`) → 1,1 s (prazo do HTML em 1 s) |
| 4 | Cada poll baixa a sala inteira e **renderiza tudo mesmo sem mudança**: 60–330 ms de main thread travado a cada 6 s | média–alta | M | medido com CPU 6× |
| 5 | Abrir pelo link do zap faz **3 GETs da sala inteira**, 2 em série no caminho crítico; tema.js bloqueia; app.js só é pedido tarde | média | P | medido: Fast 3G 4,9 s → 3,5 s; Slow 3G 17,4 s → 11,1 s só com HTML; o GET a menos tira mais 1 RTT (estimado) |
| 6 | Diva PNG 512×512 (191 KB, 241 KB a de gorro) pra um círculo de 56 px; no natal baixa **as duas** | média | P | medido: 432 KB de 575 KB da primeira visita; WebP 168 px ≈ 4 KB |
| 7 | Pix: 1 GET por pessoa a cada 30 s | baixa–média | P | medido: 30 pessoas = 60 req/min |
| 8 | Sem backoff em erro; cada poll em rede morta segura um fetch de até 8 s | baixa | P | código |
| 9 | localStorage: cada `room()` faz `JSON.parse` da gaveta inteira (com a cópia da sala); a bolinha relê **todas** as gavetas a cada render | baixa–média | P–M | medido: +35–40 ms por render com 60 eventos guardados |
| 10 | DOM: 300 itens abertos = 6.659 nós; a lista de quem divide (`.who`) é montada em todo item mesmo escondida | baixa | P | medido |

SSE (EventSource do REST do Firebase) é o passo estrutural depois do 1, 4 e 7: troca "baixa a sala a cada 6 s" por "recebe só quando muda". Esforço M–G (o banco falso precisa falar SSE). Detalhes em A5.

---

## A. Sync com o banco (rede, banda, Firebase)

### A1. PUT da sala inteira a cada poll quando nada foi apagado · **alta · P** · medido no banco falso (com a semântica do Firebase), não visto em produção

- `app.js:596`: `const changed = canon(merged) !== canon(remote);` compara a sala **limpa** (`merge()` → `clean()`, que sempre devolve `deleted: []` e `gone: []`) com a resposta **crua** do banco.
- O Realtime Database não guarda lista nem objeto vazio: `deleted: []`, `gone: []` (e `people: []`/`expenses: []` de sala nova) somem no banco e não voltam no GET. Em toda sala em que ninguém apagou nem editou nada, `changed` fica `true` em todo sync → `apiPut()` (`app.js:559-569`) a cada poll, de cada aparelho com a nota na tela.
- O PUT do REST do Firebase responde com o corpo gravado (só não responde com `?print=silent`), então **cada poll baixa a sala duas vezes**.
- O `specs/_banco.cjs` guarda o JSON como veio (`this.arvore.rooms[...] = v`), com as listas vazias: por isso nenhum cenário pega isso.
- Medido: `bench.cjs --firebase` (banco falso podando vazio como o Firebase), 10 pessoas/100 gastos, 600 polls: **600 GET + 600 PUT**, 9,75 MB baixados no GET + 9,75 MB na resposta do PUT. Sem o `--firebase`: 0 PUT.
- Impacto: dobra a banda do Firebase (o teto do Spark é o download), uma escrita por aparelho a cada 6 s, 1 ida a mais na rede ruim a cada poll (o próximo poll espera o PUT, por causa do `saving`). Não estraga dado: os aparelhos gravam a mesma coisa, o ETag não muda, não há 412 em cascata.
- Como confirmar em 1 minuto: DevTools → Network num evento sem nada apagado; se aparecer `PUT rooms/<id>.json` a cada ~6 s, é isso.
- Recomendação:
  1. `app.js:596`: `canon(merged) !== canon(clean(remote))` (o `clean()` normaliza o que falta; o que é de verdade novo continua diferente).
  2. `apiPut`: `roomUrl(id) + '?print=silent'` (204, sem corpo). O 412 já traz a sala atual e o ETag novo no corpo/cabeçalho: dá pra mesclar em cima dele em vez de baixar de novo (`app.js:603-606`).
  3. `specs/_banco.cjs`: podar lista/objeto vazio ao gravar, como o Firebase. É o que faria um cenário pegar isso (e qualquer outra diferença de "o banco devolve diferente do que gravei").

### A2. O poll baixa a sala inteira a cada 6 s · média · estimado a partir do medido

- `app.js:23` (`POLL_MS = 6000`), `app.js:635-643`, `baixa()` em `app.js:550-556`: GET de `rooms/<id>.json` inteiro, com `X-Firebase-ETag: true`. O ETag só é usado no `if-match` da escrita; o REST do Firebase, pela documentação, não tem GET condicional (`If-None-Match` → 304) — **suspeita**, não testei em produção. `?shallow=true` não serve (devolve só as chaves).
- Fotos **não** vêm no poll: moram em `fotos/<sala>` e o `carregaFoto()` (`app.js:2531-2549`) baixa uma vez por evento, atrás do `?mesa`. Bom.
- Para (bom): o intervalo continua, mas pula com `document.hidden` (`app.js:638`), e volta a sincronizar no `visibilitychange` (`app.js:644-646`). Tela apagada no bar = sem poll.
- Banda por aparelho por hora **com a nota na tela** (600 polls), JSON cru (se o Firebase comprime e se a cobrança conta comprimido: **não verificado**; o gzip divide por ~6):

| sala | só GET | com o PUT do A1 |
|---|---|---|
| 5 pessoas / 30 gastos (4,8 KB) | 2,9 MB/h | 5,8 MB/h |
| 10 / 100 (16,3 KB) | 9,8 MB/h | 19,6 MB/h |
| 30 / 300 (62,7 KB) | 37,6 MB/h | 75 MB/h |

- Spark: 10 GB/mês de download (valor da página de preços; conferir). Com 10p/100g e o A1, ~510 horas-aparelho de tela por mês; sem o A1, ~1.000. Não sei o volume de uso hoje, então não digo que estoura; digo que é o primeiro teto que o app bate se crescer, e que o A1 corta pela metade a folga.
- Recomendação, em degraus:
  1. (P) Corrigir o A1.
  2. (P) Poll adaptativo: 6 s enquanto houve mudança nos últimos ~3 min ou a pessoa mexeu; 20–30 s com a sala parada; sync na hora no `visibilitychange`/`focus`/`online`. Corta ~3× a banda numa noite com pausas longas (estimado).
  3. (M–G) SSE, abaixo (A5).

### A3. Pix: 1 GET por pessoa a cada 30 s · baixa–média · P · medido

- `app.js:640` (`++tick % 5` → `loadPixKeys()`), `app.js:1097-1124`: `Promise.all` de um GET `pix/<sala>/<pessoa>/key.json` por pessoa. A regra só abre `.read` no `key` (o `tok` é segredo), então não dá pra ler tudo num pedido sem mudar a regra.
- Medido: 30 pessoas → 60 pedidos/min; 10 pessoas em 600 polls → 1.200 pedidos. Cada resposta é ~20–100 B de corpo; o que pesa é cabeçalho e, se o Firebase servir HTTP/1.1 (**suspeita**), a fila de 6 conexões por host competindo com o GET da sala no 3G. O custo de cabeçalho/TLS entra na conta de download do Firebase (pela documentação; estimei ~0,5 KB/pedido → 1,8 MB/h com 30 pessoas).
- Recomendação: no poll, reler só quem importa pra tela: `me` + quem recebe no acerto (`settlements(...).map(t => t.to)`, que é o que o copiar pix e o texto do zap usam: `app.js:2008`, `5118`). Chave muda pouco: 2–5 min em vez de 30 s, e na hora quando a pessoa abre o cartão do pix. Mudar a estrutura (nó público `pixKey/<sala>` lido de uma vez) é M e mexe nas regras: só se o SSE vier.

### A4. Sem backoff em erro · baixa · P · código

- `app.js:612-620`: falhou, o próximo poll tenta em 6 s; o `noBanco()` (`app.js:542-546`) segura até 8 s (`REDE_MS`). Em rede morta há quase sempre um fetch pendurado: rádio acordado, bateria.
- O timer do `noBanco` nunca é limpo (de propósito, cobre a leitura do corpo): inofensivo.
- Recomendação: `navigator.onLine === false` pula o poll e o evento `online` sincroniza na hora; falhas seguidas dobram o intervalo até ~60 s; sucesso, `visibilitychange` ou toque da pessoa zeram.
- Risco relacionado (**suspeita**): o prazo de 8 s vale até o fim do corpo. Sala grande (milhares de gastos, ~300 KB cru) num Slow 3G (~50 KB/s) passa de 8 s se o Firebase não comprimir: o sync nunca termina e a nota fica "Offline" pra sempre. Medir prazo até o primeiro byte, não até o fim, resolve.

### A5. SSE (EventSource): dá, sem dependência · M–G · estimado

- O REST do Firebase faz streaming: `new EventSource(roomUrl(groupId))` recebe `put` (primeiro a sala inteira, depois `{path, data}` de cada mudança), `patch`, `keep-alive` (~30 s), `cancel`, `auth_revoked`. É nativo do navegador. A CSP já deixa (`connect-src https://*.firebaseio.com`; o redirect pra outro host `*.firebaseio.com` também passa).
- Ganho (estimado): parado, ~0 B (só o keep-alive). Cada mudança manda a sala pra quem está ouvindo (o app grava a sala inteira, então o evento vem com `path: "/"` e a sala toda). Sala 10p/100g, noite com 60 mudanças e 5 aparelhos: ~5 MB, contra ~100 MB do poll com o A1 (5 aparelhos × 1 h de tela × 19,6 MB). E a nota atualiza na hora, não em até 6 s.
- Custos e cuidados:
  - **Spark tem teto de 100 conexões simultâneas** (valor da página de preços; conferir). Cada aba visível segura uma. Fechar no `visibilitychange` (hidden) e reabrir ao voltar; acima do teto o Firebase recusa, e aí cair pro poll.
  - Escrita continua como hoje (GET com ETag + merge + PUT `if-match`), só quando há mudança local: o stream não traz ETag.
  - 3G engasgado: conexão parada não dá erro. Vigia: sem `keep-alive` nem evento por ~45 s, fecha e reabre; erro seguido → volta pro poll.
  - Testes: o `_banco.cjs`/`_serve.cjs` precisam servir `text/event-stream`. É o grosso do esforço.
- Alternativa barata ao SSE, **não recomendo como está**: poll só do `updatedAt`. Ele não marca toda gravação: o `merge()` fica com o maior `updatedAt` (`app.js:416`), então uma mescla que sobe gasto de outro aparelho pode gravar com o mesmo `updatedAt` e quem só olha ele perde a mudança. Precisaria de um contador de revisão (regra nova que aceite o app no ar).

### A6. Escrita: PUT da sala inteira com `if-match` · já está bom

- `sync()` (`app.js:582-628`): baixa com ETag, mescla, grava com `if-match`; 412 → baixa de novo e mescla de novo, até 3 vezes. Exclusão vence (tombstone em `deleted`), edição concorrente vira `gone` com `lostTo`. Não perde edição concorrente. `deNovo` evita esperar o próximo poll.
- Custo: a sala inteira sobe a cada mudança (62,7 KB cru pra um gasto, numa sala de 300 itens; ~1,3 s de upload num 3G de 400 kbps). Upload não conta no Spark. PATCH de um item só brigaria com a concorrência das listas indexadas: não vale a troca.

---

## B. Render e main thread

### B1. Render a cada poll, mesmo sem mudança · média–alta · M · medido com CPU 6×

- `sync()` chama `render()` sempre (`app.js:599`), e o `render()` (`app.js:1708-1746`) refaz por `innerHTML` o `#mineRows`, `#settle`, `#expenses`, `#gone`, o `<select>` e os chips do anotar, a cada 6 s.
- Medido (mediana / pior, CPU 6×):

| sala | render, lista fechada | render, 300 itens abertos | long tasks | nós DOM |
|---|---|---|---|---|
| 5p / 30g | 57–85 ms | — | ~95 ms | 383 (587 aberta) |
| 10p / 100g | 121 ms | 146 ms | ~136 ms | 570 (1.664) |
| 30p / 300g | 137–224 ms (p90 338) | 329–335 ms | 193–423 ms | 1.057 (6.659) |

- O que pesa (CPU profile, 30p/300g, 25 s, 4 renders): `getClientRects` 176 ms (layout forçado), GC 65 ms, `getBoundingClientRect` 51 ms (mais layout forçado), `renderAcerto` 50 ms, `gaveta` 44 ms (JSON.parse do localStorage), `canon` ~54 ms (dois `JSON.stringify` de 62 KB com replacer ordenando chaves).
- Layout forçado:
  - `viraQuite()` faz `app.style.setProperty('--vq', ...)` no `#app` **em todo render**, com valor novo (vem do `Date.now()`) (`app.js:1770`). Propriedade custom no topo invalida o estilo da nota toda.
  - Logo depois o `separaCabecalho()` lê `getClientRects` (`app.js:1803`, `1814-1818`) → recalcula estilo e layout ali mesmo. Mais adiante o `agendaSouEFab()` lê `getBoundingClientRect` (`app.js:1977-1981`) depois dos `innerHTML` → segundo layout forçado no mesmo render.
- Impacto: a cada 6 s um travamento de 100–400 ms num celular barato; toque ou rolagem nesse instante engasga. Foco não se perde (medido: o `<select>` do pagante focado continua focado depois do poll); o `<select>` aberto no Android durante o poll não dá pra testar headless (**suspeita** de fechar sozinho).
- Recomendação:
  1. (P) `sync()`: guardar o `canon` do `state` anterior e só chamar `render()` se mudou (ou se `pixKeys` mudou). As animações já retomam pelo relógio (atraso negativo), e os outros gatilhos do render (IntersectionObserver, cartões, toques) continuam. Com o A1 corrigido, o poll parado vira "um GET e mais nada". Cuidado: o comentário do `render()` avisa que a ordem dos `agenda…()` importa; pular o render inteiro não mexe na ordem.
  2. (P) `--vq` só quando `virou.em` muda, e no elemento que usa, não no `#app`. `separaCabecalho()` só quando o texto do cabeçalho mudou (o `ResizeObserver` já cobre o resto: `app.js:1819`).
  3. (P) `cacheSave()` (`app.js:598`) só quando mudou: hoje grava ~63 KB no localStorage a cada poll (síncrono, no main thread).
  4. (M) Comparar o HTML gerado com o anterior antes do `innerHTML` (o padrão `dataset.k` já existe no `#whoLine`, `#chegada`, `#pixLine`). Não funciona enquanto o HTML levar tempo dentro (`--nt:${-(Date.now() % TREME_MS)}`, `animation-delay` negativo): isso teria que sair do HTML (um relógio único em variável no `:root`).

### B2. A lista de quem divide é montada escondida · baixa · P · medido

- `renderItens()` (`app.js:2368-2486`) monta em todo item o `howText(e, nomeHtml, true)` com um `<span>` colorido por pessoa do `among`, dentro de `.who`, que o CSS esconde (`.who{display:none}`, só `.item.open .who` aparece). Com 300 itens de ~15 pessoas: 6.659 nós, a maior parte invisível.
- Recomendação: montar o `.who` (e o `.by`) só nos itens de `openItems`. Corta ~2/3 dos nós e do tempo do render com "ver todos".

### B3. Algoritmos · já está bom (com uma ressalva)

- `balances()` O(gastos × pessoas no gasto); `settlements()` guloso O(P log P) (não é o mínimo de transferências, mas é previsível e barato); `merge()` com `Map`/`Set`, O(n), salvo o `todos.find` do conflito de edição (raro).
- `zerouEm()` (`app.js:771-781`) refaz o `semMigalha()` (com `sort`) depois de cada gasto: O(G × P log P). Medido ~5 ms por render a 6× com 300×30. Com milhares de gastos vira dezenas de ms: dá pra lembrar o último ponto de zero e só continuar dali. Baixa.
- `clean()` roda 2× por sync (`merge(state, remote)` limpa os dois, e o `state` já está limpo) e `canon()` 2×: alguns ms a 6× com 62 KB. Some com o B1.1.
- `nameOf`/`colorOf` fazem `find` por pessoa a cada chamada: O(linhas × P), irrelevante nos tamanhos medidos.
- `formatador()` criando os `Intl.DateTimeFormat` uma vez só: bom.

### B4. A bolinha relê todas as gavetas a cada render · baixa–média · P · medido

- `atualizaBolinha()` (`app.js:4019-4037`) roda no fim de todo render quando existe `navigator.setAppBadge` (Chrome desktop, iPhone com o app instalado; no Chrome do Android **não sei**). Ela chama `meusEventos()` (`app.js:3791-3815`), que faz `JSON.parse` de **todas** as gavetas `tolisa:*` com a cópia da sala, `clean()` de cada uma e `balances` + `settlements` de cada evento.
- Medido (CPU 6×, sala 10p/100g): com 60 eventos guardados, `gaveta` sobe de 18 ms pra 102 ms no profile e o render fica ~35–40 ms mais caro.
- Recomendação: os outros eventos não mudam enquanto esta aba está aberta. Calcular a conta deles uma vez (ao abrir) e no render só refazer o evento aberto.

### B5. `room()` relê a gaveta inteira a cada chamada · baixa · P · medido

- `gaveta()`/`room()`/`setRoom()` (`app.js:130-142`, `274-278`) leem e gravam o JSON inteiro da gaveta, com a cópia da sala (63 KB na sala de 300 itens). Num sync: `cacheSave()` (lê + grava), `avisaPagos()` (`room()`, às vezes `setRoom`), `agendaMinha()`, `whoPix()`.
- Recomendação: guardar o último texto lido e o objeto já parseado por chave (`ls.get(k) === ultimoTexto ? ultimoObjeto : parse`). Continua "quem lê pega o que está no localStorage na hora", só não parseia de novo o mesmo texto. Não muda as duas gavetas (regra do CLAUDE.md).

### B6. Rolagem · baixa · P · código

- `vaza()` (`app.js:4440-4455`) roda em todo evento de `scroll`, sem `requestAnimationFrame`: lê `offsetHeight` dos irmãos e `getBoundingClientRect` de três elementos e troca classe. O `confere()` da ficha (`app.js:5728`) também. Rolagem longa no celular barato = layout a cada evento.
- Recomendação: juntar num `requestAnimationFrame` (um por quadro).

---

## C. Animações, timers e sessão longa

### C1. Natal e "tudo quite" seguram o main thread · **alta** · P–M · medido

Custo do main thread com a nota parada (sem poll), 15–20 s, sala pequena:

| situação | CPU 1× | CPU 6× |
|---|---|---|
| papel, com dívida | 1,5 ms/s | **5 ms/s** |
| **natal** (o padrão agora), com dívida | 158–252 ms/s | **552 ms/s** (55% do main thread) |
| natal sem a neve | 76 ms/s | — |
| natal sem a neve e sem o cordão | 2 ms/s | — |
| **papel, tudo quite** (neon) | 90 ms/s | **513 ms/s** (51%) |
| quite sem o `.queima` | 6,8 ms/s | — |
| quite, movimento reduzido | 0 | — |

Causas (isoladas uma a uma com CSS por cima, sem mexer no repo):

- **Neve** (`style.css:963-967`): anima `transform`, mas o `@keyframes neva` usa `translateY(var(--ladrilho))` (`style.css:966`). Com variável dentro do keyframe o Chrome não passa a animação pro compositor: estilo recalculado a cada quadro em duas camadas de tela cheia. Trocar por dois keyframes com px fixos (180 e 260) caiu de 158 pra 107 ms/s.
- **Cordão de luzes** (`style.css:993-996`, `@keyframes lampada`): anima `filter` (drop-shadow) e `opacity` em `::before`/`::after`, infinito. `filter` roda no main thread.
- **Neon do quite**: os três `<rect>` do `.queima` (`app.js:2085-2091`) animam `stroke-dashoffset` (`@keyframes vaivem`, `style.css:250`), infinito: pintura no main thread em todo quadro. Isso sozinho é ~83 ms/s a 1×.

Impacto: o celular fica aberto a noite toda no bar. Metade do main thread ocupada parado = bateria, aquecimento e o poll/toque disputando com a animação. Natal + quite juntos devem saturar um aparelho barato (não medi a combinação).

Recomendação (mudança visual: termina com preview, regra do CLAUDE.md):
- Neve: keyframes com px fixos (P). Some a maior parte do custo sem mudar nada na tela.
- Cordão: animar só `opacity` de uma camada com o brilho já pintado (o drop-shadow fica parado), ou piscar por alguns ciclos e parar (P).
- Neon `.queima`: trocar o `stroke-dashoffset` por `transform` (translate de um gradiente/máscara), ou rodar o vaivém por ~1 min e parar, ou pausar quando a caixa sai da tela (IntersectionObserver) (P–M).
- `pulsaFab` (`style.css:351`, `filter: brightness` infinito, só quando o ✎ ainda chama) entra na mesma conta; não medi isolado.

### C2. Vazamento em sessão longa · já está bom · medido

- 600 syncs acelerados (o equivalente a 1 h de poll de 6 s), sala 10p/100g, `--firebase`: heap 1,7 → 2,2 MB (estável depois do primeiro minuto), nós DOM estáveis (~1.179), listeners estáveis (51), localStorage estável (20 KB).
- O `neonAnda()` cancela o quadro e o timer antes de marcar outro; as filas de animação (`anim.cutucas`) são limpas no `rearmaAnims()`; o toast reaproveita o timer.
- Pequeno: o `cutuca()` (`app.js:945-967`) põe um listener de `scroll` que só sai quando o botão aparece; o `rearmaAnims()` limpa o timer mas não esse listener. Limitado a 2 por evento aberto. Desprezível.
- `requestAnimationFrame`, timers e animação CSS param sozinhos com a aba escondida.

---

## D. Carregamento

### D1. `sw.js`: 3 s de prazo por arquivo, em série · **alta** · P · medido

- `sw.js:4` (`PRAZO_MS = 3000`), `sw.js:14-40`: tudo é rede primeiro; com cópia no cache, espera até 3 s pela rede antes de usar a cópia, **inclusive** os arquivos com `?v=`, que são imutáveis (o `?v=` vira o SHA no deploy).
- Medido (`sw.cjs`, tudo no cache, cada arquivo do site demorando 10 s): HTML sai em 3,0 s; `tema.js` (síncrono no `<head>`) mais 3 s; `style.css`/`qr.js`/`diva.png` mais 3 s; `app.js` só começa depois, mais 3 s. **A nota aparece em 12,1 s**, vinda do cache.
- Variante 1 (servida pelo proxy): cache primeiro pra `?v=` e pra `.woff2`/`.png` (a rede continua atualizando o cache em segundo plano, o `rede`/`grava` que já existe): **3,1 s**. Variante 2: isso + prazo do HTML em 1 s: **1,1 s**.
- Recomendação: no `fetch`, se `!nav && url.searchParams.has('v')`, responder `caches.match(e.request)` e só ir pra rede sem cópia. Arquivo sem `?v=` (fontes, imagens): cópia na hora, rede atualiza por trás. HTML: manter rede primeiro (é ele que traz o `?v=` novo), com prazo menor (1–1,5 s). Mudou estratégia → trocar o `CACHE` (regra do CLAUDE.md).

### D2. Primeira visita pelo link do zap · média · P · medido

Cascata medida no Fast 3G (CPU 6×, tema papel): HTML 0–593 ms → `tema.js` 660–1.229 (bloqueia) → `style.css`/`qr.js`/`diva.png` a partir de 1.239 → **`app.js` só começa em 2.222** e termina em 3.530 (dividindo banda com a diva) → **GET da sala nº 1** 3.657–4.228 → **GET nº 2** 4.243–4.813 → nota em ~4,9 s → GET nº 3 + pix.

- `tema.js` (`index.html:16`) é script síncrono no `<head>`: 1 RTT inteiro (0,56 s no Fast 3G, 2 s no Slow 3G) antes do CSS. É 1,2 KB.
- `app.js` e `qr.js` no fim do `<body>` (`index.html:98-99`): o Chromium só pediu o `app.js` depois do CSS.
- 3 GETs da sala inteira ao abrir por link: `enterRoom()` baixa pra saber se existe (`app.js:3599`), chama `openGroup()`, que baixa de novo (`app.js:3695`), e no fim `startPolling(); sync()` baixa a terceira (`app.js:3732-3733`). Os dois primeiros estão em série no caminho crítico. Abrindo pela lista (evento já conhecido) são 2: `openGroup` + `sync`.
- Variante medida (proxy reescrevendo o HTML: `tema.js` em linha com o hash na CSP, `qr.js`/`app.js` com `defer` no `<head>`, diva de 4 KB): **Fast 3G 4,9 s → 3,5 s (FCP 2,2 → 1,7 s); Slow 3G 17,4 s → 11,1 s (FCP 7,5 → 5,5 s)**. Tirar o GET repetido corta mais 1 RTT: ~2,9 s / ~9 s (estimado).
- Recomendação:
  1. `tema.js` em linha no `<head>`, com o sha256 na CSP (o `_regras.cjs` já confere o do script do fim; mesmo esquema). Ou deixar o arquivo e só ganhar com o D1 nas visitas seguintes.
  2. `<script defer src="qr.js">` e `<script defer src="app.js">` no `<head>` (mesma ordem de execução, depois do parse, como hoje; o `app.js` é pedido junto com o CSS). Sem build, sem dependência.
  3. `enterRoom()` passar a sala que já baixou (`existing`) e o ETag pro `openGroup()`; o `openGroup()` não baixar de novo, e o primeiro `sync()` esperar o primeiro poll ou usar o ETag.
- Avaliação do `app.js` (~100 KB gzip, 298 KB cru): compilar e rodar o IIFE levou 94–165 ms a 6× (medido com marcação no começo e no fim do arquivo). Não é o gargalo; o tamanho importa na rede, não no parse.
- `?v=`: o `pages.yml` troca **todo** `?v=` pelo SHA do commit, então todo deploy invalida `tema.js`, `qr.js`, `style.css` e `app.js` juntos. 21 dos 24 merges recentes mexeram no `app.js`/`style.css`, então hash por arquivo pouparia pouco (o CSS, 28 KB gzip, quando só o JS muda). Baixa.

### D3. Diva em PNG 512×512 pra um círculo de 56 px · média · P · medido

- `index.html:40` (`<img class="stain" src="diva.png">`), `.stain` 70×70 com padding 7 (`style.css:21`), fichinhas de 34 px. `diva.png` 191 KB, `diva-natal.png` 241 KB, ambas 512×512.
- No natal o HTML pede `diva.png`, o `aplicaTema()` troca pra `diva-natal.png` (`app.js:504-505`), e o navegador baixa as duas: **432 KB de imagem numa primeira visita de 575 KB** (medido, Fast 3G e Slow 3G). Fora do natal, 191 KB de 339 KB.
- O tempo até a nota quase não muda (o Chromium prioriza os scripts; medido com a diva trocada por 4 KB: 5,2 s vs 4,9 s, dentro do ruído). O custo é plano de dados e banda dividida com o GET da sala que vem logo depois.
- Medido com o `convert`: 168×168 (3× de 56 px) em WebP q80 = **3,9 KB** (a de gorro 4,4 KB); PNG 168×168 = 40 KB.
- Recomendação: WebP 168–192 px (com o PNG pequeno de reserva se quiser), e o `<img>` do HTML sem a diva errada no natal: `src` decidido pelo `tema.js` (que já roda antes) via atributo no `<html>` + CSS, ou o `src` só posto pelo `aplicaTema()`. Trocar a imagem pede preview (regra do CLAUDE.md).

### D4. Outros itens de carregamento · baixa

- Fontes com `font-display: swap` (`style.css:1-2`): não seguram a pintura. VT323 (18 KB) só é pedida depois do CSS; um `<link rel="preload" as="font" type="font/woff2" crossorigin>` adiantaria ~1 RTT no texto certo. Permanent Marker (30 KB) só vem quando usada: bom.
- `style.css` 97 KB cru / 28 KB gzip bloqueia a pintura (é o normal); o tema todo mora nele. Aceitável.
- Cloudflare Web Analytics com `type="module"`: não bloqueia.
- `og.png`, `og2.png` (741 KB cada), `og3–6.jpg` na raiz não são referenciados por nada: vão no artefato do Pages mas ninguém baixa. Peso de repo, não de usuário.

---

## E. localStorage

- Uma gaveta por evento (`tolisa:<sala>`) com a cópia inteira da sala (`snapshot`), e nada é apagado: `esconde()` só marca `hidden` (de propósito, pra não perder o `tok` do pix).
- Tamanho: a gaveta é ~ o JSON da sala (63 KB na sala de 300 itens; ~5–16 KB nas de 30–100). A cota é de ~5 MB por origem nos navegadores comuns: dá centenas de eventos típicos antes de encher. Baixa.
- Se encher: `ls.set()` devolve `false` sem erro (`app.js:99-105`); a cópia offline para de atualizar e o `paysSeen` não grava (o aviso de "te pagou" pode repetir). O tok do pix está protegido: sem gravar o tok, a chave não sobe (`app.js:1221`). Bom.
- Recomendação (P–M, só se aparecer gente com muito evento): podar o `snapshot` das gavetas escondidas ou paradas há muito tempo, mantendo `code`, `me` e `pixTokens`. O custo de CPU de ler tudo (B4, B5) aparece bem antes da cota.

---

## F. O que já está bom

- Poll para com a aba escondida e volta na hora com `visibilitychange`.
- Escrita com ETag + `if-match` + merge + 3 tentativas: concorrência resolvida sem perder edição (A6).
- Prazo em todo fetch do banco (`noBanco`) com `AbortController`: rede engasgada vira "Offline", não trava o app.
- Abre o evento conhecido na hora com a cópia do aparelho e atualiza por cima (`openGroup`, `app.js:3687-3691`).
- Fotos fora da sala (`fotos/<sala>`), baixadas uma vez, atrás de flag.
- Sem vazamento em 600 syncs (C2). Animações JS (neon, máquina de escrever, ficha) cancelam o timer/quadro anterior.
- Papel com dívida parado: 1,5 ms/s de main thread. Movimento reduzido zera tudo.
- `Intl.DateTimeFormat` criado uma vez; `dataset.k` evitando refazer cabeçalho, chegada e pix.
- Cache do SW sem crescer por deploy (o `guarda()` apaga as versões velhas do mesmo arquivo) e sem uma cópia do `index.html` por evento.
- Zero dependência no site; nenhuma recomendação aqui precisa de uma.

## G. Suspeitas não confirmadas

- O Firebase de produção devolve sem `deleted`/`gone` vazios (base do A1): é como o RTDB funciona, mas não olhei produção.
- O REST do Firebase comprime (gzip) a resposta e a cobrança do Spark conta o tamanho comprimido: não verificado. Muda os MB/h do A2 em até ~6×.
- O REST do Firebase não tem GET condicional (304): pela documentação, não testado.
- O host do Firebase serve HTTP/2 ou HTTP/1.1 (fila dos GETs do pix): não verificado.
- O `<select>` nativo aberto no Android fecha quando o poll refaz as `<option>`: não testável em headless.
- `navigator.setAppBadge` existe no Chrome do Android: não sei (decide se o B4 pega o Android).
- CPU 6× no Chromium de desktop é uma aproximação do Android barato; a GPU e a pintura de um aparelho real podem pesar diferente, principalmente no C1.

## H. Ordem sugerida

1. A1 (canon com `clean(remote)` + `?print=silent` + banco falso podando vazio): P, corta metade da banda e uma escrita a cada 6 s.
2. D1 (cache primeiro nos `?v=`): P, 12 s → 3 s na rede travada.
3. C1 neve com px fixos + cordão só com opacity + vaivém do neon que para: P–M, com preview.
4. B1.1/B1.2 (não renderizar sem mudança; `--vq` e `separaCabecalho` só quando precisa): P–M.
5. D2 (defer no `<head>`, tema.js em linha, um GET a menos) + D3 (diva WebP pequena): P.
6. A3 (pix só de quem recebe, menos vezes) + A4 (backoff/online) + A2.2 (poll adaptativo): P.
7. B2, B4, B5, B6: P cada, quando sobrar tempo.
8. SSE (A5): M–G, se a banda ou a demora de 6 s virarem problema de verdade.
