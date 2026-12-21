# 5 · Auditoria dos cenários Cucumber (BDD)

Só leitura: nada no repo foi editado. Medições feitas em 2026-12-21 no `main` (8bb0cf4), máquina de 4 núcleos.

Critério usado em tudo abaixo (Cucumber Book / BDD in Action / Writing Great Specifications + pirâmide):
**cenário = regra de negócio que a pessoa sente** (tela, zap, pix copiado, aviso no celular, outro aparelho vendo).
Conta, formato, decisão pura → unidade (`node --test`). Regra de arquivo → `specs/_regras.cjs`. Infra, cota,
protocolo, limpeza, migração, configuração → unidade ou some.

Legenda: **M** manter · **R** reescrever · **U** mover pra unidade · **E** mover pra `_regras`/estático (ou auditoria) · **A** apagar.

---

## 0. Resumo em números

| | hoje | depois da limpeza (estimativa) |
|---|---|---|
| site: cenários (casos com Esquema) | **214 (225)** | **~154 (~155)**: 111 M + 43 R |
| site: tempo `npm test` (4 núcleos) | **70–76 s** de parede, 251–288 s de CPU | **~50–55 s** de parede (−26% de CPU só no que sai; −30% contando os R que perdem passos e aparelhos extras) |
| site: passos executados | 1639 | ~1100 |
| site: definições de passo | 452 (260 usadas 1 vez, **7 nunca usadas**) | ~300 |
| servidor: cenários (casos) | **60 (89)**, 2,2 s | **21 (~23)** Cucumber + ~40 testes `node --test` (os 48 de antes do 55578a2 servem de base) |
| servidor: definições de passo | 126 (73 usadas 1 vez) | ~45 |
| unidade nova no site | 0 | ~25 testes `node --test` (<1 s) cobrindo os 30 cenários que descem |
| `_regras.cjs` novo | — | 3 regras (vocabulário do `.feature`, todo `role="button"` com `tabindex`, flag no `?testes`) |

Classificação do site: **111 M · 43 R · 30 U · 5 E · 25 A** (214).
Classificação do servidor: **12 M · 9 R · 39 U · 0 A** (60).

O ganho de tempo é real mas modesto (~20 s). O ganho grande é outro: (a) a spec volta a ser legível como produto,
(b) a regra para de deixar entrar cenário de infra, e (c) o servidor volta a ter teste de unidade, que é o que a
maior parte dele sempre foi (ver §1.2).

Fontes das medições: `npm test` (225 passed, 1m10s; 2ª rodada com `--reporter=json`, 76 s), `cd servidor && npm test`
(89 passed, 2,2 s), `npx bddgen export --unused-steps`, script de contagem de uso de passo com `@cucumber/cucumber-expressions`,
`npx cucumber-js --dry-run --format usage-json` no servidor.

Arquivos mais caros (CPU somada): anotar 57 s (média 2,5 s/cenário), evento 47 s, acerto 41 s, meus-eventos 29 s,
pix 23 s, aviso 20 s. Os 9 cenários mais lentos são todos do `anotar.feature` (3–4 s cada: abrem 2 aparelhos).

---

## 1. O caso que motivou: 9f63e34 "cron: evento apagado do banco leva as inscrições e o tok"

`servidor/specs/features/cobranca.feature:46-72` — `Regra: evento que sumiu do banco não guarda inscrição`, 3 cenários,
5 passos novos (`servidor/specs/passos/cobranca.cjs:27-47`) e um ramo novo no `fetch` falso (`_mundo.cjs:102`).

Veredito: **os 3 → U (um teste de unidade com tabela). Nenhum é cenário.**

1. **Ninguém sente.** O que mudou é o KV: some `sub:` e `tok:`. Os `Então` são `a Ana tem 0 aparelhos inscritos`,
   `o tok da Ana não fica mais guardado` (cobranca.feature:54-56, 63-65, 71-72). Não existe tela, zap ou celular que
   mostre isso. O motivo real é cota de KV e o prazo do aviso de privacidade (LGPD) — requisito sério, mas de
   retenção de dado, não de comportamento.
2. **O único `Então` "de comportamento" não testa a mudança.** `Então nenhum aviso foi mandado` (cobranca.feature:53)
   já passava antes do commit: `lembra()` faz `if (!sala) continue;` (`servidor/src/index.js:388`) desde sempre.
   É um passo que dá cara de comportamento a um teste de armazenamento.
3. **O passo mexe no formato do KV por dentro.** `que a Ana se inscreveu com o aparelho 1 há 2 dias` reescreve
   `x.metadata.em` direto no Map do KV falso (`servidor/specs/passos/cobranca.cjs:28-35`). Mudou o formato da
   inscrição, o cenário quebra sem o comportamento mudar — a definição de teste de unidade disfarçado.
4. **As bordas que importam são de decisão pura**: apagado + velha → apaga sub e tok; apagado + de hoje → fica;
   503 → fica; pessoa com uma velha e uma de hoje → sai a velha, tok fica. Isso é tabela:

```js
// servidor/test/esquece.test.mjs (sugestão; precisa `export` no esquece() de src/index.js:351)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lembra } from '../src/index.js';
const DIA = 864e5, AGORA = Date.parse('2026-04-01T22:00:00Z');
for (const [caso, banco, idades, subsQueFicam, tokFica] of [
  ['apagado: a inscrição velha sai e leva o tok', null, [2], 0, false],
  ['apagado: a de hoje fica (o evento pode não ter chegado)', null, [2, 0], 1, true],
  ['banco fora do ar não é apagado', 503, [2], 1, true],
]) test(caso, async () => {
  const kv = kvFalso(); /* põe sub:sala:ana:N com metadata.em = AGORA - idade*DIA e tok:sala:ana */
  globalThis.fetch = async () => banco === 503 ? new Response('', { status: 503 }) : Response.json(null);
  await lembra({ KV: kv, FIREBASE_DB: 'https://x' }, AGORA);
  assert.equal(kv.chaves('sub:').length, subsQueFicam);
  assert.equal(!!(await kv.get('tok:sala:ana')), tokFica);
});
```

**Por que ele virou cenário:** o próprio repo mandou. `servidor/CLAUDE.md` diz "Uma regra nova da API entra como
cenário na feature dela; bug corrigido ganha o cenário que o pegaria". E o commit 55578a2 (2026-11-08) converteu
**os 50 testes `node:test` do servidor em 79 cenários** ("os 50 testes do node:test viraram 79 cenários").
Ou seja: o servidor não tem teste de unidade porque alguém trocou todos por Gherkin há 6 semanas. Os arquivos
antigos estão em `git show 55578a2^:servidor/test/api.test.js` (25 testes), `digital.test.js` (16) e
`visitas.test.js` (7): ponto de partida pronto pra volta.

---

## 2. Inventário por arquivo — site (`specs/features/`)

### acerto.feature — 34 cenários (36 casos) · M19 R4 U6 E1 A4

| linha | cenário | | motivo |
|---|---|---|---|
| 13 | o acerto é o mínimo de transferências | M | a regra central do produto |
| 24 | a nota de quem deve | R | 6 `Então`; 2 são layout (`o sincronizado fica no rodapé, depois do código de barras`, `a página não fica mais larga que a tela`): isso é preview, não cenário. Fica `eu devo` + 1 botão de quitar |
| 33 | a nota de quem tem a receber | M | |
| 39 | quitar pelo ✔ | M | |
| 48 | pagar só uma parte | M | absorve o `Então o cartão pergunta "Pagar?"` do 60 |
| 60 | quitar é pagar tudo; com menos, o cartão vira pagar | A | microcopy do cartão; vira 1 passo no 48 |
| 68 | todos os pagamentos ficam à vista | M | regressão real ("pagamento que some parece que nunca foi feito") |
| 80 | desfazer um pagamento | R | 19 passos, 3 regras num cenário (volto atrás, toque duplo no carimbo, desfazer+outro aparelho); 2,7–3,4 s. Texto abaixo |
| 105 | quitar e avisar no zap | M | |
| 114 | cobrar no zap quem me deve | M | o único e2e da cobrança |
| 128 | cobrar de novo a mesma pessoa lembra de outro jeito | U | rodízio de frases: `frasesDaCobrança(n)` |
| 141 | Esquema: a cobrança muda de tom (3 casos) | U | dias → frase, função pura; tabela no `node --test` |
| 154 | cobrar abre o zap na escolha de contato | A | vira um `E` no 114 |
| 160 | copiar o pix já com o valor, e o quitei fica esperando | M | o e2e do pix copiado |
| 171 | pagar uma parte e copiar o pix dessa parte | R | o `Então` é o BR Code cru com CRC (`…6304F8BE`): formato é unidade (`brCode`, `crc16`). Cenário diz "o pix copiado é de R$ 50,00 pro Fernando" |
| 184 | o pix do cartão de pagar não passa do que eu devo | U | `min(digitado, devido)` |
| 196 | sem chave pix, o cartão de pagar não oferece pix | M | |
| 201 | a rede engasga e o copiar pix fica | M | regressão de rede ruim, sentida |
| 208 | mandar a comanda pro zap | M | |
| 229 | quem deve o mesmo pra mesma pessoa vira uma linha só | U | agrupamento do texto da comanda: função pura de `settlements` |
| 249 | a comanda de uma viagem longa sai inteira | U | corte em 25 + total: lógica pura; o canvas não precisa de 74 gastos num navegador |
| 259 | os botões dizem o que fazem | A | mesmo `Então` do 201 (`os botões da minha linha são "✔ paguei" e "copiar pix"`) |
| 264 | no dedo o ✔ é fácil de acertar, no mouse não sobra área | E | `44px`/`30px` é auditoria de alvo de toque: `contraste.cjs` (que já força hover/active), não CI |
| 271 | quem recebe vê o aviso quando alguém paga | M | absorve o 284 |
| 279 | dois pagamentos juntos viram um aviso só | M | |
| 284 | o aviso também chega pra quem usa leitor de tela | A | vira `E o leitor de tela anuncia…` no 271 (economiza um navegador) |
| 289 | quem não recebeu não vê aviso | M | |
| 295 | quem recebe perdoa depois de quem deve já ter marcado paguei… | R | `E o banco tem 2 pagamentos do Klinsmann pro Fernando` (302) → `E o Klinsmann não me deve nada` |
| 304 | quem recebe dá baixa no que recebeu por fora | M | |
| 316 | só dívida pequena se perdoa | M | e2e do perdão; o limite (R$ 50, 1 dia) também em unidade |
| 329 | dívida de hoje ainda não se perdoa | U | `podePerdoar(valor, idade)`, junto com o limite de R$ 50 |
| 336 | quem perdoa conta no zap | M | |
| 343 | desfazer um perdão | M | |
| 352 | quem devia fica sabendo do perdão | M | |

Reescrita do pior (acerto.feature:80):

```gherkin
  Cenário: desfazer um pagamento traz a dívida de volta, pra todo mundo
    Quando eu abro o evento como Lia
    E eu quito a primeira linha de Minha conta
    E eu desfaço o pagamento "Lia → Fernando"
    Então eu devo R$ 117,84 pro Fernando
    E nenhum pagamento está carimbado
    Quando eu abro o evento como Fernando em outro aparelho
    Então a Lia me deve R$ 117,84
```
(o "começo a desfazer e volto atrás" e o "toque duplo no carimbo" são guarda de clique: se já mordeu, viram 1 cenário curto cada; se não, saem.)

### anotar.feature — 23 cenários · M13 R6 U1 A3

| linha | cenário | | motivo |
|---|---|---|---|
| 12 | a lista de itens | A | confere a festa de exemplo (6 itens, primeiro item, `✎ está chamando` — animação). Nenhuma regra |
| 19 | o item abre e fecha tocando em qualquer parte dele | A | área de clique; o "tocar no item mostra quem divide" já está no 216 |
| 30 | anotar pelo ✎ e o outro aparelho ver | M | o cenário que prova que grava e sincroniza |
| 40 | outro aparelho grava no meio e os dois itens ficam | R | `Então o banco tem os itens "Cerveja" e "Gelo"` → `Quando eu abro o evento em outro aparelho / Então a lista tem "Cerveja" e "Gelo"`. Perda de dado é sentida; o if-match fica no passo |
| 46 | o gasto anotado enquanto o anterior ainda grava sobe junto | R | idem; e `que o banco demora pra gravar` → `que a rede tá lenta` |
| 53 | o mesmo gasto anotado duas vezes pede confirmação | M | ótimo cenário de produto |
| 71 | dividir em partes diferentes | R | 17 passos, 5 regras (ordem dos campos, faltam R$, falta pagar, outro aparelho, "lista separada em 2 dias"). Texto abaixo |
| 95 | o valor entra pelos centavos, como no app do banco | U | máscara de dígito → "5.001.234,56": `mascaraCentavos()` |
| 109 | apagar um item deixa ele recolhido no fim… | M | absorve o recálculo do Falta pagar do 146 |
| 121 | editar um item | M | |
| 133 | quem não editou vê o que mudou desde a última visita | M | |
| 146 | excluir um item | A | **é a mesma ação do 109** com outra frase (`eu apago o` × `eu excluo o`, anotar.cjs:166 × 210); o recálculo vai pro 109 |
| 163 | desistir da edição não suja o próximo anotar | M | regressão sentida |
| 174 | Esc fecha o anotar e o teclado volta pro ✎ | M | foco é acessibilidade sentida |
| 181 | editar um item de partes diferentes volta com as partes | M | |
| 195 | depois de anotar, o próximo gasto começa do zero | R | roteiro de clique (aba igual, aba partes); junta com o 163 numa `Regra: o próximo anotar começa limpo` |
| 207 | a nota sincronizando não tira o campo de quem digita a parte | M | bug real de foco |
| 216 | faltou alguém no gasto: põe ali mesmo, e já divide | R | `E o evento no banco tem Fernando, Júlia, Lia, Mengla, Klinsmann e Bia` → `E a turma é …` (o que a tela mostra) |
| 227 | a nota sincronizando não tira o nome de quem está entrando | M | (pode virar 2º Exemplo de uma Regra com o 207) |
| 234 | as ajudas de conta das partes diferentes | R | 15 passos, 7 `Então`: frase antes das abas, aba marcada, chips somem (layout → preview); fica só "dividir o resto igual completa as partes" e "tirar alguém tira a parte dele" |
| 261 | qualquer um corrige o item, e ele continua de quem anotou | M | |
| 278 | quem trocou de nome continua dona do que anotou | M | |
| 289 | quem chega com o nome antigo não ganha os itens de ninguém | M | |

Reescrita (anotar.feature:71):

```gherkin
  Cenário: dividir em partes diferentes
    Quando eu abro o evento como Júlia
    E eu anoto "Janta" de R$ 42,84 com R$ 18,87 pra Lia e R$ 23,97 pra Mengla
    Então embaixo da "Janta" está escrito "Júlia pagou · Lia 18,87, Mengla 23,97"
    E falta pagar:
      | quem      | paga pra | valor  |
      | Mengla    | Fernando | 198,40 |
      | Lia       | Fernando | 136,71 |
      | Klinsmann | Fernando | 30,77  |
      | Klinsmann | Júlia    | 77,56  |

  Cenário: as partes só fecham quando somam o valor
    Quando eu abro o evento como Júlia
    E eu começo a anotar "Janta" de R$ 42,84 com R$ 18,87 pra Lia e R$ 20,00 pra Mengla
    Então o formulário diz que faltam R$ 3,97
    E ainda não dá pra anotar
```

### aparelho.feature — 6 cenários · M2 R3 A1

A descrição (aparelho.feature:4-5) é implementação: "duas gavetas: `tolisa`… e `tolisa:<sala>`". Isso é do `CLAUDE.md`, não da spec.

| linha | cenário | | motivo |
|---|---|---|---|
| 13 | o Fernando chega no admin pela tela inicial | M | (arquivo errado: não é "o que fica guardado no aparelho") |
| 18 | o Fernando também chega no admin pela tela de outro evento | A | outro caminho pro mesmo `Então` |
| 23 | quem não é o Fernando não vê o admin, nem testando tudo | M | privacidade |
| 29 | quem já usava o site não perde quem é nem o segredo da chave | R | `o aparelho guarda que eu sou "fernando" e o segredo "tok-antigo"` (33) e `não guarda mais nada do jeito antigo` (34) = formato do localStorage → unidade da migração. Cenário: "continua sou Fernando e troca a própria chave" |
| 36 | o segredo da chave nova fica na gaveta do evento | R | `o segredo que o banco guarda pra Júlia é o que ficou no aparelho` (40) → `depois de recarregar, eu ainda troco a minha chave` |
| 44 | o último evento de antes da lista aparece nela | R | tira `o aparelho não guarda mais o último evento na gaveta dele` (60) e o docstring do cartão inteiro; e confira se a migração "de antes da lista" ainda precisa existir — se não, sai junto com o código |

```gherkin
  Cenário: quem já usava o site continua sendo quem era, e dono da própria chave
    Dado que este aparelho é do tempo de antes, como Fernando, dono da chave pix dele
    Quando eu abro o evento
    Então o cabeçalho diz "sou Fernando"
    E o cartão de quem é você deixa trocar e apagar a minha chave
```

### aviso.feature — 14 cenários · M13 U1

Bem escrito no geral: para no que o app pede pra API (aviso.feature:7-8 diz por quê), que é a fronteira observável.

| linha | cenário | | motivo |
|---|---|---|---|
| 13, 17, 21, 28, 35, 40, 55, 60, 68, 80, 89, 97, 113 | (os 13 restantes) | M | comportamento sentido: quem é oferecido, quem é avisado, iPhone/Instagram, mêsversário abre o cobrar |
| 49 | o evento esquecido antes de o esquecer desligar o aviso para de tocar | U | conserto de dado antigo ("Antes, esquecer só tirava…"): unidade da migração, e sai quando o código sair |

### conta.feature — 4 cenários · M2 A2

| linha | cenário | | motivo |
|---|---|---|---|
| 9 | sem pedir pra testar, o anotar não oferece a foto da conta | A | flag desligada é configuração; vira regra única no `_regras` (toda flag em teste nasce desligada e liga no `?testes`) |
| 14 | quem ligou a foto pelo link antigo continua com o modo mesa | A | migração de flag: configuração pura |
| 21 | a foto da conta fica guardada no evento | M | |
| 32 | a miniatura amplia pra ler, e a ampliada troca a foto | M | |

### digital.feature (site) — 7 cenários · M3 R1 E1 A2

| linha | cenário | | motivo |
|---|---|---|---|
| 16 | os eventos guardados na digital voltam num celular novo | M | |
| 27 | quem usa teclado também guarda na digital | E | o bug era `<a>` sem `tabindex` (digital.cjs:39): exatamente a regra "todo `<a>` sem href tem role e tabindex" que o `_regras.cjs:180` já confere |
| 34 | a digital só aparece pra quem pediu, e o aparelho lembra | A | flag |
| 41 | sem pedir pra testar a digital, a chave de outro aparelho não oferece liberar | A | flag |
| 53 | limpei o navegador e a digital libera a minha chave | M | |
| 61 | a digital só libera a chave que ela mesma cadastrou | M | |
| 69 | com a digital antiga, a chave salva do jeito de sempre | R | `Então o banco guarda a chave da Júlia` → `Então aparece o aviso "Pix salvo…"` e o cartão mostra a chave |

### dividir.feature — 5 cenários · M3 U2

| linha | cenário | | motivo |
|---|---|---|---|
| 11 | no empréstimo, a frase diz quanto o outro passa a dever | M | |
| 22 | R$ 100,00 entre três, quem deve paga o mesmo | M | o e2e do arredondamento |
| 30 | o gasto com centavo sobrando continua dividido igualmente | M | regressão: a edição volta na aba certa |
| 37 | trocar só a descrição não muda quem leva o centavo a mais | U | `no banco, o centavo a mais… continua com a mesma pessoa` (42): é o merge/edição preservando o resto → unidade do `merge()`/edição |
| 47 | quem pagou 2 centavos a menos sai do falta pagar | U | `semMigalha()`; já espelhado no servidor (cobranca.feature:93) — um teste de unidade com a mesma tabela roda contra os dois |

### evento.feature — 45 cenários (46 casos) · M24 R12 U2 E1 A6

| linha | cenário | | motivo |
|---|---|---|---|
| 6 | um nome novo no campo já cria o evento | R | tira `E o banco tem 1 evento` |
| 13 | dois toques no botão criam um evento só | R | `Então o banco tem 1 evento` → `Então a lista de eventos tem só "praia"` |
| 18 | no cartão do evento, um nome novo também cria direto | A | outro caminho pro mesmo `Então` do 6 (se quiser os dois, Esquema com coluna "de onde") |
| 26 | Esquema: link de evento que não existe não oferece criar (2) | M | |
| 40 | tocar fora também volta pro código | A | fechar por fora já está no 334; variação de gesto |
| 47 | o voltar do celular fecha a tela dos eventos | M | |
| 55 | Esc fecha o cartão, como tocar fora | M | |
| 63 | sem evento, o Esc não some com o cartão do código | M | |
| 68 | o evento novo ganha um código sorteado, e a tela fica com o nome | R | 3 regras em 1 (código sorteado; recarregar não pergunta; `?evento=bailedamada` colado pergunta). Separar a 3ª |
| 80 | nome digitado que já é de outra turma pergunta | M | privacidade sentida, bem escrito |
| 91 | o evento antigo da turma ainda abre pelo nome | M | (tirar `E o banco tem 1 evento`) |
| 99 | no cartão do evento, nome de outra turma também pergunta | A | outro caminho pro 80 |
| 107 | colar o link do zap no campo abre o evento | M | |
| 121 | o nome de um evento da lista abre ele, sem criar outro igual | M | |
| 129 | o link pode dizer quem vai abrir | M | |
| 142 | na mesa, a turma escaneia o QR e cai no evento | M | |
| 150 | embaixo do QR, o link do evento se copia num toque | M | |
| 158 | a plaquinha de mesa impressa leva pro evento | M | |
| 167 | o evento que acabou de nascer, só comigo, já mostra o QR | M | tela acesa é sentida |
| 179 | quem chega pelo link do grupo diz quem é na própria nota | M | onboarding central |
| 194 | quem chega e não está na turma se põe na lista | R | `E o evento no banco tem Fernando, Júlia, Lia e Bia` → `E a turma é …` |
| 205 | quem chega e põe mais de um nome ainda diz quem é | M | |
| 215 | o quem do link não troca quem o aparelho já é | M | |
| 221 | link antigo, com ?senha=, continua abrindo | U | parse do link (`?senha=`, `?evento=`, link colado com texto): uma função, uma tabela |
| 227 | o cartão do evento é a tela inicial, com o evento aberto marcado | R | docstring com o cartão inteiro (TÔ LISA / mas não devo a ninguém / … / VOLTAR) + voltar + quem é você + sem sair: snapshot de tela, quebra a cada palavra. Texto abaixo |
| 254 | antes do primeiro gasto, compartilhar chama a turma pelo zap | M | |
| 265 | no celular, o convite vai pela folha de compartilhar | M | |
| 273 | se a folha de compartilhar falha, fica copiado o link | M | |
| 281 | o subtítulo e o rodapé da nota só vêm com a conta | A | presença de elemento de layout: preview |
| 291 | no caderno em branco, a caixa abre o anotar | M | |
| 297 | sozinho no evento, a caixa também chama a turma | M | |
| 308 | sozinho no evento, a caixa ainda anota | A | mesmo `Então` do 291 |
| 314 | evento novo começa pela lista de gente | R | docstring-snapshot + `o evento no banco tem Fernando e Lia`. Texto abaixo |
| 334 | fechar a lista de gente volta pra nota… | R | tira o docstring; `Então o cartão pergunta "Quem vai?"` basta |
| 350 | tocar no nome deixa corrigir sem apagar a pessoa | R | banco → `a turma é` |
| 359 | o nome que ficou na caixa entra no pronto | R | banco → `a turma é` |
| 366 | o ✕ da lista diz quem ele tira | E | nome acessível de botão: entra na auditoria (`contraste.cjs` já abre toda janela) como "todo botão tem nome que não é só símbolo" |
| 374 | outra pessoa no quem é você abre a lista de gente | R | banco → `a turma é` |
| 389 | ninguém divide cor, por maior que seja a turma | U | `PALETTE` por índice é função pura (`corDe(i)` distinta pra i < n). Atenção: é o exemplo da skill `gherkin` — trocar o exemplo de lá |
| 395 | quem cria o evento é o nome que pôs no "seu nome" | M | |
| 405 | no evento novo, o Quem vai? já vem com o meu nome | M | |
| 414 | evento de uma pessoa só não pergunta quem é você | A | caso particular do 395 (o primeiro nome é o meu) |
| 421 | o evento sumiu do banco, e a cópia do aparelho traz ele de volta | R | título e passos com "banco"; docstring do cartão; `o evento volta pro banco com o Carvão` → `outro aparelho vê o Carvão` |
| 440 | a rede engasgada vira offline, e a nota tenta de novo | M | |
| 450 | o evento sumiu do banco e eu desisto dele | R | título; o resto ok |

Reescritas (evento.feature:227 e :314):

```gherkin
  Cenário: o nome do evento leva pra lista dos meus eventos, com o aberto marcado
    Dado o evento "bailedamada" com Fernando, Júlia e Lia
    Quando eu abro o evento como Lia
    E eu toco no nome do evento
    Então a lista de eventos é:
      | bailedamada | quite | aberto |
    Quando eu toco em voltar
    Então a nota volta

  Cenário: evento novo começa pela lista de gente, sem nome repetido
    Dado que eu abro o site sem evento
    Quando eu crio o evento "praia"
    E eu ponho Fernando, Júlia e Lia na lista
    E eu tiro a Júlia da lista
    E eu tento pôr fernando na lista de novo
    Então aparece o aviso "Já tem alguém com esse nome. Põe o sobrenome?"
    Quando eu continuo
    Então a turma é Fernando e Lia
    E o cabeçalho diz "sou Fernando"
```
(`a turma é {gente}` lê o que a tela mostra; que a turma grava e o outro aparelho vê já está provado no anotar.feature:30.)

### galera.feature — 5 cenários · M3 A2

| linha | cenário | | motivo |
|---|---|---|---|
| 13 | sem pedir pra testar, o Quem vai? não mostra a galera | A | flag |
| 18 | pedir pra testar tudo liga de uma vez o que está em teste | A | `Quando`/`Então` idênticos ao 45 (`começo a escrever "cha"` → `Charles`); o "`?testes` liga tudo" vira regra no `_regras` |
| 32 | uma pessoa de cada evento, e cada uma é a mesma de lá | M | (`o evento no banco tem` → `a turma é`) |
| 40 | quem racha mais vem primeiro… | M | |
| 45 | escrevendo o nome, a galera fica só com quem bate | M | |

### instalar.feature — 5 cenários · M4 A1

| linha | cenário | | motivo |
|---|---|---|---|
| 9 | no Android, o instalar do topo chama o convite | M | |
| 15 | quem acabou de chegar já instala, da tela de início | A | outro botão, mesmo `Então` (ou Esquema "no topo / na tela de início") |
| 22 | no iPhone, o instalar do topo ensina o caminho do Safari | M | |
| 29 | com o tô lisa já instalado, não tem botão de instalar | M | |
| 34 | navegador que não instala não mostra o botão | M | |

### itens.feature — 2 cenários · R1 E1

| linha | cenário | | motivo |
|---|---|---|---|
| 15 | convida até abrir uma vez | R | "de pé"/"afundada" é sombra de CSS (anotar.cjs:4, 151): vai pra preview. Fica o texto "ver os 3 itens" → "3 itens", e voltar a convidar pra outra pessoa |
| 25 | pelo teclado | E | `#itemsHead` é `div role="button" tabindex="0"` (index.html:59) e o Enter/Espaço vem do `keydown` global pra todo `[role="button"]` (app.js:4463-4471). O que pode quebrar é faltar o `tabindex`: generalizar a regra do `_regras.cjs:180` de `<a>` pra qualquer elemento com `role="button"` |

### meus-eventos.feature — 19 cenários · M8 R4 U5 A2

| linha | cenário | | motivo |
|---|---|---|---|
| 17 | a lista vem pela última mudança no evento… | M | |
| 27 | a data da lista vem do banco, mesmo do que mudou em outro aparelho | R | título: "a lista sabe do que mudou em outro aparelho" |
| 38 | os eventos em que entrei ficam no cartão, com o meu saldo | R | docstring de 21 linhas do cartão + cores. Usar a tabela `a lista de eventos é:` com saldo e cor |
| 71 | o endereço sem código é a lista de eventos | R | docstring + 4 regras (foco, colar link, tocar na lista); fica o endereço vazio → lista, e o resto já está coberto |
| 95 | dá pra ir pra outro evento direto do cartão do evento | A | mesmo `colar o link` do 71, outra porta |
| 103 | o ✕ esquece o evento só da lista… | M | |
| 114 | esquecer o evento aberto leva pro cartão do código | M | |
| 122 | a tela inicial também esquece evento | A | outra porta pro 103 |
| 131 | o que mudou em outro aparelho entra no saldo da lista e no extrato | M | o e2e do extrato |
| 144 | o extrato soma o que já me pagaram, em todos os eventos | U | soma por evento (perdão não conta, o que eu paguei não entra): função pura |
| 156 | evento parado em que me devem diz há quanto tempo | U | rótulo da data por papel e idade: função pura |
| 168 | com a lista cheia, evento quite há um dia desce pros quitados antigos | M | e2e do recolher (o mais lento: 2,5–3,4 s; dá pra montar o estado direto em vez de entrar em 4 eventos) |
| 181 | com poucos eventos, o quitado fica à vista pra sempre | U | o mesmo particionamento do 168, outra entrada |
| 191 | a cobrança de evento parado muda o tom | U | dias → frase |
| 205 | depois de um mês parado, quem cobra é a diva | U | dias → frase |
| 211 | o nome de um evento da lista que sumiu do banco não cria outro sem perguntar | R | título/passo "sumiu do banco" → "sumiu" |
| 223 | a bolinha soma os acertos de todos os meus eventos | M | |
| 229 | tudo acertado, a bolinha some | M | |
| 237 | o evento esquecido sai da bolinha | M | |

### pix.feature — 17 cenários (23 casos) · M6 R8 U2 A1

O padrão "`E o banco guarda a chave do Fernando "…"`" aparece 13 vezes (pix.feature:33, 50, 72, 105, 114, 123, 126, 147, 160, 175 + `não tem chave` 61, 134, 169). O que a pessoa vê é o cartão de quem é você com a chave, ou quem deve copiando o pix. Trocar por `o cartão de quem é você mostra a minha chave "…"` (mesma página, sem custo).

| linha | cenário | | motivo |
|---|---|---|---|
| 13 | Esquema: `<tipo>` não passa (3) | U | validação de chave (fixo, e-mail sem ponto, CPF com DV errado): tabela. Fica 1 Exemplo e2e "chave torta fica vermelha até corrigir" |
| 28 | Esquema: `<tipo>` passa (4) | U | normalização (minúscula, `+55`): tabela |
| 43 | Esquema: CPF passa depois do aviso (2) | R | 1 exemplo basta (o formato com ponto é unidade); banco → cartão |
| 57 | CPF sem confirmar o aviso não salva | R | banco → "o cartão ainda oferece cadastrar" |
| 63 | outro aparelho não troca a chave | R | **`eu tento gravar a chave … direto no banco` / `o banco recusa` (68-71) é validação de banco**, que o `CLAUDE.md` já diz que não vira cenário e que o `_regras.cjs:54-104` já executa. Fica a parte da tela |
| 74 | o quem é você aberto antes da chave chegar mostra ela quando chega | M | regressão de rede lenta |
| 82 | o quem é você que já fechou não volta… | M | |
| 92 | o quem é você aberto enquanto a chave salva… | M | |
| 101 | sem chave, o cartão de quem é você cadastra | R | banco |
| 107 | trocar a chave no aparelho que cadastrou | R | banco |
| 117 | apagar a chave, e outro aparelho cadastrar de novo | R | `o banco guarda a chave do Fernando ""` → `o cartão oferece cadastrar` |
| 128 | aparelho sem espaço não cadastra a chave | R | banco (o aviso já é o comportamento) |
| 141 | um toque usa a minha chave de sempre | M | (banco → cartão) |
| 150 | sendo outra pessoa, o aparelho não oferece a chave do dono | M | |
| 156 | no terceiro evento como Fernando, a chave entra sozinha | R | banco → cartão |
| 163 | o CPF não vai sozinho pro evento seguinte | M | (banco → cartão) |
| 171 | outra chave, pelo cartão de quem é você | A | mesmo caminho do 101/107 |

```gherkin
  Cenário: a chave cadastrada em outro aparelho só se vê, não se troca
    Dado que o Fernando já cadastrou a chave pix "7d9f2a1c-3b4e-4f5a-8c6d-0e1f2a3b4c5d" em outro aparelho
    Quando eu abro o evento como Fernando
    Então não aparece o botão de cadastrar pix
    E o cartão de quem é você mostra a chave, cadastrada em outro aparelho
```

### service-worker.feature — 6 cenários · U6

O arquivo inteiro é teste de unidade em Gherkin: o passo carrega o `sw.js` num `vm` com `caches`, `fetch` e `setTimeout` falsos (specs/passos/sw.cjs:1-50), sem navegador (0,1 s por cenário). A descrição fala de "Response body is already used". O `busca()` do sw.cjs vira `test/sw.test.cjs` quase sem mudança.

| linha | cenário | | motivo |
|---|---|---|---|
| 6, 14, 18, 26, 35, 39 | (todos) | U | ordem copia→lê, erro não vai pro cache, versão nova substitui, prazo da rede: tudo `node --test` |

### tema.feature — 6 cenários (8 casos) · M3 U2 E1

| linha | cenário | | motivo |
|---|---|---|---|
| 11 | cada toque troca o tema, e o aparelho lembra | M | |
| 25 | quem não usa o dedo também troca o tema | E | alcance por Tab (aparelho.cjs:69): mesma regra estática do `role="button"`/`<button>` |
| 30 | no tema do celular, o recibo segue o claro e o escuro dele | M | |
| 39 | no fim do ano, quem nunca escolheu chega no natal… | M | o e2e do natal |
| 51 | passado o dia de Reis, o natal sai do padrão | U | `temaPadrao(data)` |
| 56 | Esquema: no natal, a diva deseja boas festas no dia (3) | U | `subtitulo(data)`: 3 recarregamentos de navegador pra testar uma tabela de datas |

### turma.feature — 9 cenários · M3 R3 U2 A1

| linha | cenário | | motivo |
|---|---|---|---|
| 15 | as mesmas pessoas, menos quem não vai, e nenhum gasto | R | banco → `a turma é`; `o evento novo não tem nenhum gasto` → `a lista não tem itens` |
| 26 | a minha chave pix vem junto, a dos outros não | R | `o segredo da chave da Lia no evento novo é só deste evento` (35) é localStorage → unidade; o resto pelo cartão |
| 38 | o evento quitado chama o próximo rolê, já com a turma | R | banco |
| 53 | a pessoa que eu já sou na turma de outro evento | M | |
| 60 | sem a turma, quem eu fui em dois eventos | U | `quemSouEu(aparelho, evento)` com tabela (2 eventos → certeza; 1 → pergunta; 2 pessoas → pergunta) |
| 67 | quem eu fui num evento só, o aparelho pergunta | M | o e2e da pergunta |
| 74 | disse que não sou, e ele não pergunta de novo | M | memória do "não" |
| 81 | no evento que eu acabei de criar, o meu nome… já sou eu | A | mesmo `Então` do evento.feature:395 |
| 91 | sou duas pessoas da turma, então o aparelho pergunta | U | mesma tabela do 60 |

### xss.feature — 2 cenários · R1 U1

| linha | cenário | | motivo |
|---|---|---|---|
| 6 | HTML nos nomes, nos itens e na chave pix | R (leve) | **fica**: é o único jeito de provar que o `esc()` foi aplicado em todo lugar que desenha (precisa do DOM). Só o `Dado que alguém gravou no banco o evento:` → `Dado um evento gravado por alguém mal-intencionado:`; o JSON no `"""` é dado de teste, pode ficar |
| 31 | emoji no limite do corte não vira meia letra | U | `clean()` cortando por ponto de código: o dono citou `clean` nominalmente |

### zerar.feature — 5 cenários · M5

Curto, uma regra por cenário, tabela onde a conta importa. Modelo pro resto. (A lógica de "época" que zera também ganha unidade junto com `balances()`.)

---

## 3. Inventário por arquivo — servidor (`servidor/specs/features/`)

No servidor quem "sente" é: a pessoa que recebe (ou não) o aviso, e o dono no painel. O resto (CORS, código HTTP,
VAPID, DER, KV, TTL, cota de fetch, secrets) é protocolo e vira `node --test`. **Aqui o tempo não muda nada (2,2 s)**:
o ganho é a spec dizer só o que o produto faz, e o teste de protocolo ficar onde dá pra ler.

### inscricao.feature — 10 cenários (17 casos) · M1 R2 U7

| linha | cenário | | motivo |
|---|---|---|---|
| 9 | o site e o localhost podem usar a API | U | CORS: `origemOk()` |
| 17 | Esquema: outro site não usa a API (4) | U | `origemOk()` com tabela |
| 29 | a chave pública sai até sem Origin | U | (o `servidor.yml` ainda confere o `/chave` depois do deploy) |
| 33 | Esquema: pedido de inscrição torto (5) | U | `limpaSub()` |
| 46 | texto que não é JSON, lista e corpo gigante | U | `corpo()` |
| 55 | id torto, método errado e rota que não existe | U | roteamento 400/405/404 |
| 63 | o primeiro tok manda, outro tok é recusado | R | é "ninguém de fora põe um celular no aviso da Ana": tira `responde 201/403` e `tok … não fica guardado como foi enviado` (sha-256 → unidade) |
| 73 | inscrever de novo o mesmo aparelho não gasta gravação | U | cota do KV |
| 79 | cada pessoa tem no máximo 5 aparelhos, sai o mais velho | M | sentido: o 6º celular desliga o mais velho |
| 85 | sair do aviso precisa do tok de quem se inscreveu | R | "só o próprio aparelho desliga o aviso" |

```gherkin
  Cenário: ninguém de fora põe um celular no aviso da Ana
    Quando a Ana liga o aviso no celular 1
    E a Ana liga o aviso no celular 2
    E alguém sem o segredo da Ana tenta ligar o aviso dela no celular 3
    Então o aviso da Ana vai para os celulares 1 e 2
    Mas não para o celular 3
```

### aviso.feature — 9 cenários (12 casos) · M3 R2 U4

| linha | cenário | | motivo |
|---|---|---|---|
| 11 | o pagamento avisa quem recebeu, uma vez só | R | tira `o aviso foi mandado como o serviço de push exige` (20, protocolo) e `a marca de aviso … some em 1 dia` (24, TTL do KV) |
| 26 | o perdão avisa quem devia, não quem perdoou | M | |
| 35 | quem marcou que recebeu não é avisado do próprio clique | M | |
| 44 | gasto novo avisa quem divide e quem pagou, menos quem anotou | M | |
| 59 | gasto de aparelho antigo, que só guardou o nome de quem anotou | U | compatibilidade de formato (`by` nome × id) |
| 68 | Esquema: lançamento velho, apagado ou inexistente não avisa (4) | R | tira `Então a API responde 404`; fica `nenhum aviso foi mandado` |
| 87 | sem ninguém inscrito, o aviso não gasta gravação | U | cota do KV |
| 95 | a inscrição que o celular apagou (410) sai do KV | U | protocolo de push |
| 104 | o aviso é assinado com a chave VAPID do Worker | U | `jwt()`: "Então o token é ES256…" é teste de unidade literal |

### cobranca.feature — 13 cenários (20 casos) · M2 R3 U8

| linha | cenário | | motivo |
|---|---|---|---|
| 12 | só quem tem a receber é cobrado, e a marca dura uma semana | R | tira `a marca de lembrete da Ana dura 7 dias` e `a Bia não ganha marca de lembrete` (KV) |
| 22 | quem já foi lembrado na semana não é cobrado de novo | M | (tira `o cron não gravou nada`) |
| 31 | evento mexido na semana não cobra nem grava nada | M | (idem) |
| 39 | a cobrança cabe nos 50 fetch por execução do plano grátis | U | cota da Cloudflare: importante, mas é teste de orçamento |
| 48 | o evento apagado leva junto as inscrições e o tok | U | **9f63e34**, ver §1 |
| 58 | a inscrição de hoje fica… | U | idem |
| 67 | banco fora do ar não é evento apagado | U | idem |
| 76 | partes que fecham, centavo que sobra, item apagado e gente que sumiu | U | `saldos()`; e `Dado que o Firebase devolve quem divide cada gasto como objeto de índices` é formato de REST. Melhor: **um teste de unidade com a mesma tabela rodando contra `balances()` do app e `saldo()` do servidor** — é o único jeito de garantir o "espelha" que o `servidor/CLAUDE.md` exige |
| 93 | até 2 centavos ninguém deve nada | U | `semMigalha()`, mesma tabela compartilhada |
| 107 | Esquema: aos 15 dias e depois todo mês (8) | U | `ultimoNiver()` puro; Gherkin aqui é só uma tabela com `Então` |
| 121 | o mêsversário é de quem recebe… vale por uma semana | U | `mesversarios()` puro |
| 136 | no mêsversário a diva avisa quem recebe, uma vez só | R | tira `a marca de mêsversário … dura 8 dias` e `o cron não gravou nada` |
| 154 | num evento parado que faz mêsversário vai um push só | R | `a Ana não ganha marca de lembrete` → `a Ana recebe 1 aviso` |

E nos que ficam: `Quando o cron das 19h roda` → `Quando dá 19h` (passo renomeado, mesmo código).

### digital.feature (servidor) — 17 cenários (23 casos) · M2 R1 U14

| linha | cenário | | motivo |
|---|---|---|---|
| 11 | guardar e entrar: a lista volta com quem sou eu | M | (tira `responde 200`) |
| 23 | assinatura de outra chave não entra | R | "a digital de outro celular não traz os meus eventos", sem `403 "assinatura não bate"` |
| 30 | assinatura mexida depois de assinar não entra | U | |
| 37 | o desafio vale uma vez só | U | |
| 45 | desafio inventado ou velho não passa | U | |
| 54 | o desafio vem com prazo de 5 minutos no KV | U | TTL |
| 58 | outra origem não guarda nem entra | U | |
| 68 | passkey de outro site (rpId) não passa | U | |
| 77 | no localhost o rpId é localhost | U | |
| 81 | sem a pessoa tocar no leitor, não entra | U | flag UP |
| 88 | o contador só anda pra frente | U | |
| 99 | passkey sincronizada fica no 0 e entra sem gravar | U | cota do KV |
| 107 | guardar de novo junta a lista, e o "eu" novo vence | M | |
| 124 | não se cadastra por cima de uma passkey que já existe | U | 409 |
| 131 | digital desconhecida não entra | U | 404 |
| 135 | Esquema: pedido de guardar torto (7) | U | validação |
| 150 | a assinatura em DER volta a ser a r\|\|s do WebCrypto | U | `derPraCru()` e `limpaEventos()`: unidade literal |

Os 14 U são a parte de segurança da passkey e **devem continuar testados** — só não em Gherkin. Eram 16 testes em `git show 55578a2^:servidor/test/digital.test.js`.

### admin.feature — 11 cenários (17 casos) · M4 R1 U6

| linha | cenário | | motivo |
|---|---|---|---|
| 11 | com a chave certa o painel recebe o resumo, o token e os códigos da digital | R | 11 passos de token, conta de serviço, CORS, cache, URL do banco. Fica: "com a chave certa o dono vê as visitas e os códigos recuperáveis" |
| 29 | chave errada não lê o banco nem devolve token | M | (texto: "chave errada não abre o painel") |
| 34 | Esquema: sem os secrets certos o painel fica desligado (5) | U | configuração: o caso-tipo do que o dono não quer em Cucumber |
| 48 | o token do Google é reaproveitado | U | cache de token |
| 53 | o endereço velho da página manda pro painel no site | U | 302 de rota velha (ou apagar junto com a rota) |
| 58 | o resumo é dos últimos 15 dias… | U | `resumo()` puro |
| 80 | o dia vira à meia-noite de São Paulo | U | `resumo()` puro |
| 94 | Esquema: o teste chega no aparelho e diz o que o cron faria hoje (3) | M | é o que o dono vê no botão; bem escrito |
| 109 | depois do lembrete da semana, o teste diz que o cron não manda de novo | M | |
| 116 | aparelho que não está em evento nenhum ainda recebe o teste | M | |
| 121 | o teste com a chave errada não manda nada | U | mesma autenticação do 29, outra rota |

---

## 4. Passos

### 4.1 Vazam implementação no texto (site, `specs/passos/`)

- **"banco" como resultado** (o padrão mais comum, 49 linhas de `.feature`): `o banco guarda a chave do/da {word} {string}` e `o banco não tem chave` (pix.cjs), `o evento no banco tem {gente}` e `o banco tem {int} evento(s)` (evento.cjs:89), `o banco tem os itens {string} e {string}` (anotar.cjs:224), `o banco tem {int} pagamento(s)…` (acerto.cjs:163), `no banco, o centavo a mais…` (anotar.cjs:100), `o evento volta pro banco com…`, `o segredo que o banco guarda…` (aparelho.cjs:41), `eu tento gravar … direto no banco` / `o banco recusa` (pix.cjs:34-38, este testa a **regra** do Firebase: status 401).
  **Causa:** a skill `gherkin` autoriza: "**Banco no `Então` é exceção nossa.** … vale conferir o banco quando ele é o resultado combinado". Essa linha precisa sair.
- **localStorage/gaveta/segredo**: `o aparelho guarda que eu sou {string} e o segredo {string}…` (aparelho.cjs:32), `o aparelho não guarda mais nada do jeito antigo` (:38), `…na gaveta dele` (:51), `o segredo da chave … no evento novo é só deste evento` (evento.cjs:253).
- **cache/service worker**: os 11 passos do sw.cjs.
- **layout/px**: `a área de toque do ✔ tem pelo menos {int}px`, `a área do ✔ tem menos de {int}px` (acerto.cjs:137-138), `o sincronizado fica no rodapé, depois do código de barras`, `a página não fica mais larga que a tela` (acerto.cjs:31-35), `a linha dos itens diz "…", (afundada|de pé)` (anotar.cjs:151).
- **"o banco demora"**: `que o banco demora pra gravar`, `… pra gravar a chave pix`, `… pra mandar as chaves pix` → "a rede tá lenta" diz o mesmo pra quem usa.
- Uns **20 `Então` leem `mundo.banco` ou `localStorage`** no corpo (lista: acerto.cjs:163, anotar.cjs:224, aparelho.cjs:38/41/51, evento.cjs:89 e os do evento novo/turma, pix.cjs `o banco guarda…`). Os do `aviso.cjs` leem o banco pra achar o id que vai pra API — esses são legítimos (a fronteira observável é o pedido de aviso).

### 4.2 Vazam implementação no texto (servidor, `servidor/specs/passos/`)

`eu faço um GET em /inscreve`, `eu mando um POST vazio em /nada`, `eu mando em /inscreve o texto …`, `a API responde {int}` (≈40 usos), `a API recusa com {int} {string}`, `a resposta libera a origem {string}`, `a resposta permite POST`, `o token é ES256 e diz quem manda…`, `uma assinatura em DER vira r||s…`, `o desafio dura {int} segundos no KV`, `que o KV tem uma chave que não é da digital`, `que o Firebase devolve quem divide cada gasto como objeto de índices`, `a conta de serviço assinou o pedido do token`, `a API pediu o token ao Google {int} vez`, `que o secret {word} está {}`, `a marca de … dura {int} dias`, `a API fez no máximo {int} chamadas externas`, `o tok d[ao] … (continua|não fica mais) guardado`. Quase todos somem com a mudança pra `node --test`.

### 4.3 Duplicação

- **Mesma ação, duas frases** (a skill proíbe: "A mesma ação, sempre com a mesma frase"):
  - `eu apago o {string}` (anotar.cjs:166) × `eu excluo o {string}` (anotar.cjs:210): os dois clicam em "excluir o gasto X" e confirmam. Por isso existem os cenários 109 e 146 do anotar.
  - `eu toco no meu nome` (evento.cjs:137) × `eu toco em quem é você` (evento.cjs:158): os dois clicam `#whoBtn`, só muda a espera.
  - `aparece o passo a passo de instalar na Tela de Início` × `aparece o passo a passo do Safari`.
  - `que o/a {word} tem a chave pix {string}` × `que o/a {word} já cadastrou a chave pix {string} em outro aparelho`; `que eu já usei a chave pix {string} em outro evento` × `… como {word}`.
  - `eu abro o evento {string}` × `eu entro no evento {string}` (e os `como {word}`): a diferença (aba nova × mesma aba) não aparece pra quem lê.
  - servidor: **5 jeitos de dizer "não gravou no KV"**: `nada foi gravado desde então`, `nada foi gravado no KV até agora`, `nada foi guardado no KV`, `o cron não gravou nada`, `só o desafio foi gravado no KV`.
- **7 passos nunca usados** (`npx bddgen export --unused-steps`): anotar.cjs:173 `a {string} de {word} aparece riscada`, anotar.cjs:230 `outro aparelho anota:`, anotar.cjs:242 `a/o {word} troca o valor…`, aparelho.cjs:64 `que eu pedi pra testar o modo mesa`, evento.cjs:27 `uma formatura com {int} pessoas…`, evento.cjs:198 `o site pergunta quem é você entre {gente}`, meus-eventos.cjs:89 `a lista à vista tem só {string}`.
- **Passo de uso único**: 260 de 452 no site (57%), 73 de 126 no servidor (58%). Vocabulário que não se reaproveita é sinal de cenário escrito como roteiro da tela do dia.

### 4.4 Genéricos demais

- **`o cartão mostra:` + `"""` do cartão inteiro** (8 usos: aparelho.feature:47, anotar.feature:58, evento.feature:232, 317, 340, 429, meus-eventos.feature:42, 74) é o pior: é um snapshot de `innerText` do overlay. Troca de uma palavra na tela quebra 3 arquivos, e o leitor não sabe qual linha é a regra. Manter só o do anotar.feature:58 (a pergunta "JÁ ANOTARAM?" com os dados do gasto é a regra); os outros viram 1-2 `Então` específicos.
- `eu confirmo`, `eu volto`, `eu continuo`, `eu salvo` estão ok (são verbos da tela atual, curtos).
- `eu toco em "dividir o resto igual"` (literal com aspas) é o único "clico em X" de verdade: ok enquanto for um só.

---

## 5. A regra enforçada

### 5.1 Onde

- **`specs/CLAUDE.md`** (novo): o Claude Code carrega quando mexe em qualquer coisa em `specs/`.
- **`servidor/CLAUDE.md`** (já existe e já carrega em `servidor/**`): trocar a seção "testes" por uma linha `@../specs/CLAUDE.md`
  (import do Claude Code) + o que é só do servidor. Não precisa de `servidor/specs/CLAUDE.md` separado.
  E **apagar** a frase "Uma regra nova da API entra como cenário na feature dela; bug corrigido ganha o cenário que o pegaria" — foi ela que gerou o 9f63e34.
- O dono falou em `agents.md`: o Claude Code lê `CLAUDE.md`, não `AGENTS.md`. Se quiser os dois, o texto mora em `specs/AGENTS.md` e o `specs/CLAUDE.md` tem só `@AGENTS.md`.

### 5.2 Texto pronto pra colar em `specs/CLAUDE.md`

```markdown
# specs/ · o que vira cenário

cenário é caro (um navegador cada, ~1 s) e é a spec que o dono lê. só entra o que quem usa o tô lisa sente.
vale pro `servidor/specs/` também: lá quem sente é quem recebe o aviso e o dono no painel.

## antes de escrever, responda em ordem

1. **a pessoa vê, toca ou recebe isso?** (tela, zap, pix copiado, aviso no celular, outro aparelho vendo) não → não é cenário.
2. **dá pra escrever sem banco, localStorage, tok, KV, cache, cron, json, código HTTP, nome de campo, seletor ou px?** não dá → é teste de dentro. reescreva pelo que aparece na tela (ou no outro aparelho), ou mude de camada.
3. **é conta, formato ou decisão com entrada e saída?** (saldo, acerto, centavo, `clean()`, merge, pix/BR Code, CRC, data, mêsversário, máscara de valor, frase da cobrança) → **unidade**: `node --test`, sem dependência, tabela de casos. no máximo um cenário mostra a regra na tela.
4. **é regra de arquivo?** (regra do banco, CSP, flag em teste, tamanho de imagem, `role="button"` no teclado) → **`_regras.cjs`**, sim ou não.
5. **é limpeza, cota, protocolo, migração ou config?** (KV, TTL, 50 fetch, CORS, 4xx, VAPID, secrets, gaveta velha) → unidade. migração sai junto com o código dela.
6. **já tem cenário com o mesmo `Então` por outra porta?** (outro botão, outra tela) → não escreva: um caminho por regra.

dúvida → unidade. subir pra cenário depois é fácil; tirar é o que a gente teve que fazer.

## é cenário (daqui)
- `acerto.feature` "quitar pelo ✔": quito e o Falta pagar muda.
- `anotar.feature` "o mesmo gasto anotado duas vezes pede confirmação".
- `evento.feature` "nome digitado que já é de outra turma pergunta": ninguém cai no churras de estranho.
- servidor `aviso.feature` "o perdão avisa quem devia, não quem perdoou".

## não é cenário (daqui)
- servidor `cobranca.feature` "o evento apagado leva junto as inscrições e o tok" (9f63e34): ninguém sente, é limpeza do KV → `node --test` no `esquece()`, com apagado / de hoje / fora do ar.
- `pix.feature` "tento gravar … direto no banco / o banco recusa": regra do banco → `npm run regras` (já confere).
- `service-worker.feature`: roda o `sw.js` num `vm`, sem navegador → `node --test`.
- `tema.feature` "no natal, a diva deseja boas festas no dia": data → frase → unidade.

## sempre
- `Então` não lê o banco nem o localStorage: diz o que a pessoa vê, ou o que outro aparelho vê.
- bug corrigido ganha teste na camada mais baixa que pegaria ele, não necessariamente cenário.
- o `npm run regras` barra palavra de implementação nos `.feature`. não contorne trocando a palavra: se precisou dela, o teste é de unidade.
```

### 5.3 Como enforçar além do texto — o que vale

1. **Checagem no `specs/_regras.cjs` (vale).** Sim/não, como as outras regras do arquivo. Olha só título e passo
   (descrição, `"""` e tabela ficam de fora: são texto da tela ou dado). Testada contra os `.feature` de hoje:

   ```js
   // ---------- cenário fala do que a pessoa vê: palavra de implementação não entra no .feature ----------
   // olha título e passo; descrição, """ (o texto da tela) e tabela ficam de fora. precisou da palavra? o teste é de unidade
   {
     const palavras = /\b(banco|firebase|localstorage|sessionstorage|gavetas?|cache|service worker|tok|token|json|secrets?|cron|fetch|seletor)\b|\d+px\b|\bdata-[a-z]+|#[a-z][a-zA-Z]+\b|\b(responde|recusa com) \d{3}\b/i;
     const siglas = /\b(KV|GET|POST|PUT|PATCH|DELETE|CORS|VAPID|ES256|DER|CBOR|JWT|rpId)\b/; // maiúscula: "se der" não é DER
     const pode = /app do banco/gi; // o app do banco da pessoa, não o nosso
     const achados = [];
     for (const dir of ['specs/features', 'servidor/specs/features'])
       for (const f of fs.readdirSync(path.join(raiz, dir)).filter((f) => f.endsWith('.feature'))) {
         let doc = false;
         le(path.join(dir, f)).split('\n').forEach((l, i) => {
           const t = l.trim();
           if (t.startsWith('"""')) return (doc = !doc);
           if (doc || !/^(Dado|Quando|Então|E|Mas|Cenário|Exemplo|Esquema do Cenário|Regra)\b/.test(t)) return;
           const s = t.replace(pode, ''), m = s.match(palavras) || s.match(siglas);
           if (m) achados.push(`${dir}/${f}:${i + 1} "${m[0]}"`);
         });
       }
     regra('cenário não fala de banco, armazenamento, protocolo nem tela por dentro',
       achados.length && `${achados.length} linhas: ${achados.slice(0, 5).join('; ')}… reescreva pelo que a pessoa vê, ou mova (specs/CLAUDE.md)`);
   }
   ```

   **Resultado hoje: 180 linhas casam — 69 no site (em 48 dos 214 cenários) e 111 no servidor (em 51 dos 60).**
   Site por termo: banco 49, armazenamento (gaveta/cache/service worker) 16, segredo técnico (tok) 2, px 2.
   Falsos positivos no site: **zero** depois de liberar "app do banco" (anotar.feature:95; acerto.feature:161 fica
   na descrição, que não é olhada). `?evento=` em `o endereço termina em "?evento=churras"` **não** casa de propósito:
   o link é o que a pessoa manda no zap. `DER` é sigla com maiúscula pra não pegar "se der". No servidor, todas as 111
   são verdadeiras pela regra do dono — inclusive `Quando o cron das 19h roda`, que nos cenários que ficam vira
   `Quando dá 19h`. Por isso a checagem **entra no fim da limpeza** (passo 6 da §6), não antes: sem lista de exceção
   que só cresce (o próprio `_regras.cjs` diz "nada de limite que alguém sobe pra passar").
   Exceção que vale discutir: o `xss.feature` ("alguém gravou no banco") — sai reescrevendo o passo (§2), não com exceção.

2. **Consertar a skill `gherkin` (vale, e é o mais barato).** (a) Apagar o parágrafo "Banco no `Então` é exceção
   nossa"; (b) pôr o checklist da §5.2 como primeira seção, com a instrução de **recusar**: "pedido de cenário pra algo
   que reprova no filtro → diga em uma linha por quê e escreva o teste na camada certa"; (c) trocar o exemplo
   ("ninguém divide cor"), que é função pura e pela própria regra nova vai pra unidade, por um de produto (o do
   "mesmo gasto anotado duas vezes"); (d) o "Fica de fora" ganha: KV, cache, migração, flag, protocolo, layout.
3. **Consertar `servidor/CLAUDE.md`, `CLAUDE.md` e `CONTRIBUTING.md` (vale).** As três hoje dizem "testes em cucumber"
   pro servidor e mandam regra nova virar cenário. Trocar por: "cenário pro que quem recebe o aviso ou o dono sente;
   o resto `node --test` em `servidor/test/`".
4. **Passo não usado barra (vale).** `npx bddgen export -c specs/playwright.config.cjs --unused-steps` lista 7 hoje.
   Sim/não, roda em 2 s; pode entrar no `npm run regras` ou no `qualidade`. No servidor, `cucumber-js --dry-run --format usage-json` dá o mesmo.
5. **Hook (vale, barato).** O `.claude/settings.json` já roda sintaxe e tipos a cada edição no `app.js`; pôr
   `node specs/_regras.cjs` também pra edição em `*.feature` dá o aviso na hora pro agente, não só no CI.
6. **`npm run unidade` no `qualidade` e no `tests.yml` (vale, é pré-requisito).** Sem casa pra unidade, todo teste
   novo continua caindo no Cucumber por falta de opção.

### 5.4 O que é exagero

- **Tag obrigatória (`@cliente`, `@negocio`)**: vira carimbo que todo cenário ganha no automático; não filtra nada.
- **Teto de cenários por feature** (ou de passos por cenário): é o "limite que alguém sobe pra passar" que o
  `_regras.cjs` recusa na linha 4. E o `evento.feature` grande é legítimo (é a porta de entrada do app).
- **Barrar `mundo.banco`/`localStorage` dentro dos `.cjs`**: tem uso legítimo (o `aviso.cjs` precisa do id pra montar
  o pedido); fica na revisão da skill, não em checagem.
- **Revisor humano obrigatório pra cada `.feature`**: o dono não quer revisar teste.

---

## 6. Ordem da limpeza (código primeiro, cenário depois)

O dono quer mudar código antes de mexer nos cenários. A ordem abaixo respeita isso: os cenários só são tocados
quando a cobertura que os substitui já está verde.

1. **Casa da unidade (código).** `node --test`, sem dependência. Site: tirar as funções puras do IIFE pra um script
   comum carregado antes do `app.js` — o precedente é o `qr.js` (comum no navegador, usado também pela `mesa/`):
   `conta.js` com `centavos`, `balances`, `semMigalha`, `settlements`, `merge`, `clean`, `crc16`/BR Code, e o que
   o §2 marcou U (máscara de valor, frase da cobrança por dias, `podePerdoar`, tema/subtítulo por data,
   `quemSouEu`, rótulo da data). Exporta com `if (typeof module === 'object') module.exports = …`. Hoje o
   `_regras.cjs:110` acha o `clean()` por regex no texto do `app.js` — isso some. Servidor: só exportar `esquece`,
   `saldos`, `limpaSub`, `corpo` etc. de `src/` (já é ESM).
   Scripts: `"unidade": "node --test test/"` na raiz e em `servidor/`; entra no `qualidade` e no `tests.yml`.
2. **Unidade do que o dono já pediu: conta, merge, clean.** Inclui a **tabela compartilhada app × servidor** (§3,
   cobranca.feature:76/93): o mesmo JSON de lançamentos rodando contra `balances()` do app e `saldo()` do servidor
   prova o "espelha" que hoje é só promessa no `servidor/CLAUDE.md`.
3. **Servidor de volta pra `node --test`.** Recuperar `git show 55578a2^:servidor/test/{api,digital,visitas}.test.js`
   (48 testes), atualizar pro `src/` de hoje, e acrescentar o do 9f63e34 (§1). Verde → apagar os 39 cenários U do
   servidor. Os 21 que ficam ganham o vocabulário novo (`dá 19h`, sem código HTTP).
4. **Site: descer os 30 U e os 5 E.** Escrever a unidade/regra de cada um (§2), ver verde, **quebrar o código de
   propósito e ver o teste novo cair** (a skill já pede isso), só então apagar o cenário. Inclui o
   `service-worker.feature` inteiro → `test/sw.test.cjs` (o `busca()` do `sw.cjs` porta quase igual) e as regras
   estáticas novas: todo elemento com `role="button"` (não só `<a>`) tem `tabindex="0"` — o Enter/Espaço já vem do `keydown` global do `app.js:4463`; toda flag em
   teste liga no `?testes`; alvo de toque ≥ 44 px e nome acessível de botão no `contraste.cjs` (auditoria, fora do CI).
5. **Site: apagar os 25 A e reescrever os 43 R.** Na reescrita: um passo novo `a turma é {gente}` e
   `o cartão de quem é você mostra a minha chave {string}` substituem os ~20 `Então` que leem o banco; os
   docstrings de cartão inteiro viram 1–2 `Então`; juntar `eu apago`/`eu excluo` e `eu toco no meu nome`/`em quem é você`;
   apagar os 7 passos sem uso. Um PR por arquivo `.feature` (o diff fica legível e o `npm test -- <arquivo>` mede).
6. **Trancar a porta.** Entram juntos: a checagem de vocabulário no `_regras.cjs` (§5.3.1, que só passa com o passo 5
   feito), o `specs/CLAUDE.md`, a skill `gherkin` corrigida, `servidor/CLAUDE.md`/`CLAUDE.md`/`CONTRIBUTING.md`
   corrigidos, o passo-sem-uso no `qualidade` e o hook. Se o dono quiser a regra antes da limpeza, a única parte que
   pode entrar já no passo 1 é o texto (`specs/CLAUDE.md` + skill + `servidor/CLAUDE.md`): ele não quebra nada e já
   impede o próximo 9f63e34.

Medir no fim: `npm test` (esperado ~50–55 s de parede em 4 núcleos, ~155 casos), `npm run unidade` (<2 s),
`npm run cobertura` antes × depois pra conferir que o `app.js` não perdeu linha executada que só cenário cobria
(a cobertura do cenário cai nas funções puras, e é esperado: elas passam a ser cobertas pela unidade).
