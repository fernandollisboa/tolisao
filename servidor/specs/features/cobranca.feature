# language: pt
Funcionalidade: A diva cobra sozinha
  Todo dia às 19h de Brasília a diva acorda. Quem tem a receber num evento parado ganha um lembrete
  (no máximo um por semana), e quem recebe ganha um aviso no mêsversário de cada dívida: aos 15 dias
  e depois todo mês. O texto do aviso o celular escreve; a API só decide quem e quando.
  A conta do saldo, as datas do mêsversário, a cota e a limpeza do evento apagado estão em test/cobranca.test.mjs.

  Contexto:
    Dado a API no ar

  Regra: o evento parado cobra quem tem a receber

    Cenário: só quem tem a receber é cobrado
      Dado um evento parado em que a Ana pagou R$ 30 dividido com a Bia e ninguém mexe há 8 dias
      E que a Ana se inscreveu com o aparelho 1
      E que a Bia se inscreveu com o aparelho 9
      Quando dá 19h
      Então o aviso vai só para o aparelho 1

    Cenário: quem já foi lembrado na semana não é cobrado de novo
      Dado um evento parado em que a Ana pagou R$ 30 dividido com a Bia e ninguém mexe há 8 dias
      E que a Ana se inscreveu com o aparelho 1
      E que a diva já cobrou às 19h
      Quando dá 19h
      Então foi mandado 1 aviso no total

    Cenário: evento mexido na semana não cobra
      Dado um evento parado em que a Ana pagou R$ 30 dividido com a Bia e ninguém mexe há 6 dias
      E que a Ana se inscreveu com o aparelho 1
      Quando dá 19h
      Então nenhum aviso foi mandado

  Regra: a dívida faz mêsversário

    Cenário: no mêsversário a diva avisa quem recebe, uma vez só, mesmo com o evento mexido
      Dado que hoje é 2026-04-01
      E o evento com Ana e Bia
      E que os lançamentos do evento são:
        | id | tipo      | valor | pagou | para     | por | quando     |
        | g1 | gasto     | 30    | Ana   | Ana, Bia | Ana | 2026-03-01 |
        | pg | pagamento | 5     | Bia   | Ana      | Bia | 2026-03-31 |
      E que o evento foi mexido pela última vez em 2026-03-31
      E que a Ana se inscreveu com o aparelho 1
      E que a Bia se inscreveu com o aparelho 9
      Quando dá 19h
      Então o aviso vai só para o aparelho 1
      Quando dá 19h
      Então foi mandado 1 aviso no total

    Cenário: num evento parado que faz mêsversário vai um aviso só
      Dado um evento parado em que a Ana pagou R$ 30 dividido com a Bia e ninguém mexe há 15 dias
      E que a Ana se inscreveu com o aparelho 1
      Quando dá 19h
      Então foi mandado 1 aviso no total
