# revisão do código · dezembro de 2026

Seis investigações (código, segurança, performance, testes e ferramental, Cucumber, lint) e uma revisão adversarial, que tentou derrubar cada achado no código. O consolidado tem a minha avaliação por cima das duas. Os relatórios originais estão nesta pasta (`investigacao-*.md`, `revisao-adversarial.md`). Os caminhos `/tmp/...` citados neles eram rascunhos da sessão e não existem mais.

## veredito geral

- **A arquitetura está certa pro tamanho do app.** Site estático + Firebase REST sem SDK + Worker pra push. O link como senha é adequado: Auth anônimo, App Check ou escrita pelo Worker custam muito e não seguram quem tem o link, que é o atacante que importa. Mover tudo pro Worker (Durable Objects/D1) não vale agora.
- **O código é bom.**
  - O `clean()` é o funil único, conferido contra as regras do banco.
  - Dinheiro sempre em centavos, sem erro de arredondamento até R$ 1 milhão.
  - ETag + `if-match` na escrita.
  - Nenhum XSS em 272 interpolações.
  - Sem vazamento de memória em 1 h de poll.
  - Quase nada de código morto.
  - Os tipos passam limpos.
- **Os problemas reais estão no sync e na rede, não na estrutura.** O bug que mais custa (#427) faz cada aparelho regravar a sala inteira a cada 6 s e aumenta a chance do outro bug real (#428, pagamento em dobro, reproduzido).
- **O excesso está nos testes.** Muita regra interna virou cenário de navegador porque o próprio repo mandava (o `servidor/CLAUDE.md:47` e a "exceção do banco" na skill `gherkin`). **O que falta é teste de unidade.**
- **Não dividir o `app.js`.** As regiões compartilham ~25 `let` de estado, e módulo ES esbarra no `?v=` e na CSP. Só a conta pura talvez vire um `conta.js`, e só se o teste diferencial da #431 pegar divergência.

## issues abertas (alta)

| # | o quê | esforço |
|---|---|---|
| #427 | sync regrava a sala inteira a cada poll (Firebase não guarda `[]`) | P |
| #428 | pagamento em dobro quando o paguei cai no meio de um poll (reproduzido) | P/M, depois da #427 |
| #429 | token da Cloudflare exposto no `npm ci` do `servidor.yml` | P (5 min) |
| #430 | deploy (pages e regras) não espera o teste da main; `qualidade` sem o servidor | P |
| #431 | testes de unidade (`node --test`) pra conta, merge, clean, pix; servidor de volta | M |
| #432 | Cucumber: limar (214→~154 no site, 60→~21 no servidor) e trancar a porta | M–G, depois da #431 |
| #433 | service worker: ~12 s pra abrir com sinal ruim, mesmo com tudo no cache | P |
| #434 | natal e tudo quite: animações ocupam metade do main thread com a nota parada | P–M, antes de 6/jan |
| #435 | render e `cacheSave` a cada poll sem mudança (100–400 ms travado a cada 6 s) | P, depois da #427 |
| #436 | ESLint, html-validate, Lighthouse CI e stylelint bloqueando, em jobs paralelos | M |

Ordem sugerida:
1. #429 e #430, que levam minutos.
2. #427 → #428 → #435, pelo sync.
3. #433 e #434, pela rede e pelas animações.
4. #436, o ferramental.
5. #431 e só depois a #432.

## issues abertas depois (o dono escolheu)

#437 (M1, link do zap), #438 (M2, diva), #439 (B8, `_banco` com as regras), #440 (B12, CSS duplicado), #441 (B6, dependabot npm, **alta**), #442 (B9, docs), #443 (B5, og órfãos e Pages).

## pra decidir (média e baixa)

**Médias**

| id | o quê | esforço | minha opinião |
|---|---|---|---|
| M1 | abrir pelo link do zap faz 3 GETs da sala (2 em série) e o `tema.js` trava o `<head>`; com `defer` + `tema.js` em linha + sem o GET repetido, de 4,9 s pra ~3 s no 3G | P | vale |
| M2 | diva PNG 512 px pra 56 px, e no natal baixam as duas (432 KB de 575 KB). WebP 168 px ≈ 4 KB. É o LCP mobile de 4,6 s | P + preview | vale |
| M3 | banda do Firebase: medir no console quanto sai hoje. Se apertar, poll adaptativo (6 s com movimento, 20–30 s parado), e SSE (`EventSource`, nativo) mais adiante | P pra medir | medir primeiro |
| M4 | backup do banco: não existe. Backup semanal cifrado esbarra no prazo de 2 anos da privacidade | P–M | decisão sua |
| M5 | natal com ano fixo (`app.js:58`, `tema.js:6`, `'réveillon 2027'`): em 1/11/2027 o natal não volta sozinho | P | vale, prazo nov/2027 |

**Baixas**

| id | o quê | minha opinião |
|---|---|---|
| B1 | `tok` do pix sem limite de tamanho; `fotos/` e `pix/` aceitam sala que não existe; a limpeza não apaga órfãos | só o teto no `tok` (≤128) e limpar órfãos na limpeza |
| B2 | pix: quem cadastra primeiro manda. Linha "confira o nome no app do banco" no cartão de pagar | vale (texto) |
| B3 | código do evento de 6 → 8 caracteres (1.400× mais caro de adivinhar testando no banco) | decisão sua; barato |
| B4 | beacon da Cloudflare sem `integrity` (lê o localStorage, onde mora o `tok`) | opcional |
| B5 | o Pages publica o repo inteiro (CLAUDE.md, specs); `og.png` = `og2.png` e `og3`–`og6` sem uso (~4 MB) | tirar os og órfãos, sim |
| B6 | dependabot só nas actions (wrangler, playwright, prettier sem PR) | decisão sua |
| B7 | pix: 1 GET por pessoa a cada 30 s; sem backoff com a rede caída | junto com M3 |
| B8 | o `_banco.cjs` não aplica as regras de `rooms` (o CLAUDE.md diz que aplica) | depois da #431 |
| B9 | doc: o CLAUDE.md diz que a privacidade está "sem link no app", mas tem link (`index.html:76`); e falta a regra "campo novo em `rooms` tem que tolerar sumir" (aba velha aberta apaga pelo `clean()`) | vale (doc) |
| B10 | flags DIGITAL, GALERA e MESA desligadas pra todo mundo (a digital sozinha são 265 linhas no app e 196 no servidor) | decisão sua: ligar ou tirar |
| B11 | `updatedAt` é controlado por quem tem o link: no passado, a limpeza apaga o evento; no futuro, nunca vence | aceitar |
| B12 | 18 seletores duplicados no CSS (stylelint) | junto com a #436, com preview |

## o que a revisão adversarial derrubou (não fazer)

- **"local vence" no merge contra adulteração** (segurança, alta): quebra a convergência entre aparelhos, que ficam regravando sem fim. E quem tem o link já consegue tudo pela tela. Baixa, no máximo um alarme.
- **"PUT vazio zera a sala"**: o merge une por id e se cura sozinho.
- **"as três cópias da conta já divergem"**: 0 divergências em 20 mil salas válidas. Só diverge com dado que as regras recusam. O teste diferencial (#431) basta.
- **host exato na CSP, push só pra hosts conhecidos, desligar `/digital` pela cota do KV**: não fecham nada que importe.
- **ESLint, Lighthouse e validador "não valem"** (ferramental): contrariava a decisão do dono e caiu.
- **largar o `?v=` de reserva**: contraria regra do CLAUDE.md.
- **TS `strict`** (531–603 erros), dividir o `app.js`, framework, comparar HTML antes do `innerHTML`: não.
