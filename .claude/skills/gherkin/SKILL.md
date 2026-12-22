---
name: gherkin
description: Escreve e revisa cenários cucumber do tô lisa (specs/features/*.feature e servidor/specs/features/*.feature, em português), e decide quando o teste nem é cenário. Use SEMPRE que for criar, mudar ou revisar um Cenário, um Contexto ou um passo em specs/passos/; quando uma mudança de comportamento no app.js pedir cenário novo; e quando o usuário pedir "testa isso", "põe um teste", "cobre esse bug", "escreve o cenário" ou perguntar se um teste "é de feature" ou "tá bem escrito".
---

# Cenário no tô lisa

O app é pequeno e a spec também. O `.feature` diz o que o app faz, pra quem só usa ele; o passo em `specs/passos/*.cjs` guarda o como. Tudo aqui é ideia pra ajudar, não lei: se o cenário fica mais claro quebrando uma, quebre.

## Primeiro: isto é cenário?

Passe pelo checklist do [`specs/CLAUDE.md`](../../../specs/CLAUDE.md) antes de escrever. Pedido de cenário pra algo que reprova nele (banco, armazenamento, protocolo, cota, conta pura, regra de arquivo): **recuse** em uma linha dizendo por quê, e escreva o teste na camada certa (`specs/unidade/`, `servidor/test/` ou `_regras.cjs`). Na dúvida, unidade.

Base: a doc oficial do Cucumber ([referência](https://cucumber.io/docs/gherkin/reference/), [better Gherkin](https://cucumber.io/docs/bdd/better-gherkin/), [BRIEF](https://cucumber.io/blog/bdd/keep-your-scenarios-brief/), [antipadrões](https://cucumber.io/docs/guides/anti-patterns/)).

## O jeito

- **O quê, não o como.** A pergunta da doc: "essa frase muda se a implementação mudar?" Se muda, ela tá no lugar errado. Nada de `PALETTE`, seletor, `localStorage`, "gera".
- **Uma regra por cenário, com título de gente.** "o mesmo gasto anotado duas vezes pede confirmação", não "teste de duplicado". Vários `Então` sobre a mesma tela tudo bem: cada cenário abre um navegador, e CI lento é pior.
- **Curto.** A doc sugere uns 3 a 5 passos e Contexto de até 4 linhas. Passou muito, talvez caiba um passo de nível mais alto.
- **`Dado` é estado, `Quando` é a ação da pessoa, `Então` é o que ela vê.** Monte o mundo direto ("Dado um evento com uma turma grande"), sem clicar até ele, a não ser que o caminho seja o próprio teste (o "evento de uma pessoa só" cria pela tela de propósito).
- **Só o dado que muda o resultado.** Concreto onde a conta é conferida (valores, datas, quem paga quem: deixe na tabela). Abstrato onde o número é só "muitos": "uma turma grande", e o 20 fica dentro do passo, com um comentário dizendo por quê. Pergunta de bolso: trocando esse dado por outro, a regra muda? Se não muda, é ruído.
- **Fala como a tela.** "eu", e os nomes das seções como aparecem: Minha conta, Falta pagar, Quem vai?, Quem é você?. A mesma ação, sempre com a mesma frase.
- **O porquê vai na descrição**, embaixo do título, em uma ou duas frases de produto. `#` é pra nota de quem mantém ("tabela repetida de propósito").
- **`Então` é o que a pessoa vê**, ou o que outro aparelho vê. Nunca o banco nem o localStorage: se só dá pra conferir lá, o teste é de unidade.

## Ferramentas, quando caírem bem

- **`Regra:`** agrupa cenários de uma regra de negócio e pode ter o próprio `Contexto:`; debaixo dela, `Exemplo:` lê melhor que `Cenário:`. Bom quando só parte do arquivo usa a mesma montagem.
- **`Esquema do Cenário:` + `Exemplos:`** quando a regra é a mesma e só o dado muda (o `<tipo> não passa` do `pix.feature`).
- **`Contexto:`** só com o que todos os cenários (do arquivo ou da Regra) usam. A festa padrão é `Dado o evento de exemplo "bailedamada"` (`specs/_festa.cjs`); quando os números entram na conta, repita a tabela no `.feature`.
- **`Mas`** pra contraste ("Mas não aparece aviso"), `"""` pra texto longo (o zap, o cartão).

## Passos

- **Procure antes de criar**: `grep -n "Given\|When\|Then" specs/passos/*.cjs`. Achou um quase igual, use ou junte. Os passos são por assunto (evento, gasto, pix, aparelho), não por feature.
- **Passo sem uso sai.** Apagou ou reescreveu cenário, apague o passo que sobrou: o `npm run regras` barra (é o `bddgen export --unused-steps`).
- **Um passo faz uma coisa.** "eu confirmo, e a página recarrega" são dois `E`.
- **Parâmetros:** `{word}`, `{string}`, `{int}`, `{num}` (valor em reais) e `{gente}` (só lista de nomes com maiúscula: "Ana, Bia e Caio"). Rode o cenário e confira que ele caiu no passo que você quis.
- **O `mundo` é por cenário.** Se um passo troca de evento, a frase diz ("eu entro no evento \"praia\"").

## Fica de fora

- Animação: confere no vídeo (`specs/video.cjs`), não em cenário.
- Validação do banco: `npm run regras`.
- Conta, data, formato, KV, cache, migração, flag, protocolo (CORS, código HTTP, VAPID), cota e layout: unidade (`node --test`) ou `npm run regras`. O `npm run regras` barra essas palavras no título e nos passos de todo `.feature`, sem exceção: casou, o cenário muda ou vira unidade.
- Esperar tempo: o relógio é falso (`AGORA` em `_mundo.cjs`); o passo avança o relógio.

## Exemplo

```gherkin
  Cenário: o mesmo gasto anotado duas vezes pede confirmação
    No rolê, quem pagou e quem tava com o celular na mão anotam o mesmo Uber, e a conta dobra sem ninguém ver.
    Quando eu abro o evento como Lia
    E a Júlia anota em outro aparelho um "Uber" de R$ 32,50 que a Lia pagou, há 3 minutos
    E eu tento anotar "Uber" de R$ 32,50 que eu paguei
    Então o cartão mostra:
      """
      JÁ ANOTARAM?
      Uber · R$ 32,50 · Lia pagou, anotado por Júlia há 3 min
      ANOTAR MESMO ASSIM
      VOLTAR
      """
```

Regra de produto, vista na tela (o cartão inteiro aqui é a regra: a pergunta com os dados do gasto), com o dado que muda o resultado (o mesmo valor, poucos minutos). O contraexemplo é o 9f63e34: "o evento apagado leva junto as inscrições e o tok" era limpeza do KV que ninguém vê, com `Então` lendo o KV. Virou uma tabela no `servidor/test/cobranca.test.mjs`.

## Antes de entregar

- Leia sem olhar o código: faz sentido pra quem só usa o app?
- Quebre a regra no código (ou volte a mudança) e veja o cenário ficar vermelho.
- `npm test -- <arquivo>` verde; `npm run qualidade` antes do PR.
