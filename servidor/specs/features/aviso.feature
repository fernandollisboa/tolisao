# language: pt
Funcionalidade: Avisar no celular
  Quando alguém marca que te pagou, te perdoa, ou anota um gasto com você, o app pede pra API avisar.
  A API não confia no pedido: relê o lançamento no evento e avisa só quem deve ser avisado,
  uma vez só, e só se o lançamento for de agora.
  O formato do push, a assinatura e a cota estão em test/aviso.test.mjs.

  Contexto:
    Dado a API no ar
    E o evento com Ana e Bia

  Cenário: o pagamento avisa quem recebeu, uma vez só
    Dado que os lançamentos do evento são:
      | id  | tipo      | valor | pagou | para | por | quando       |
      | pg1 | pagamento | 10    | Bia   | Ana  | Bia | há 1 segundo |
    E que a Ana se inscreveu com o aparelho 1
    E que a Bia se inscreveu com o aparelho 9
    Quando o app avisa do lançamento "pg1"
    Então o aviso vai só para o aparelho 1
    Quando o app avisa de novo do lançamento "pg1"
    Então foi mandado 1 aviso no total

  Cenário: o perdão avisa quem devia, não quem perdoou
    Dado que os lançamentos do evento são:
      | id  | tipo   | valor | pagou | para | por | quando       |
      | pd1 | perdão | 5     | Bia   | Ana  | Ana | há 1 segundo |
    E que a Ana se inscreveu com o aparelho 1
    E que a Bia se inscreveu com o aparelho 9
    Quando o app avisa do lançamento "pd1"
    Então o aviso vai só para o aparelho 9

  Cenário: quem marcou que recebeu não é avisado do próprio clique
    Dado que os lançamentos do evento são:
      | id  | tipo      | valor | pagou | para | por | quando       |
      | rc1 | pagamento | 5     | Bia   | Ana  | Ana | há 1 segundo |
    E que a Ana se inscreveu com o aparelho 1
    Quando o app avisa do lançamento "rc1"
    Então nenhum aviso foi mandado

  Cenário: gasto novo avisa quem divide e quem pagou, menos quem anotou, uma vez só
    Dado o evento com Ana, Bia e Caio
    E que os lançamentos do evento são:
      | id | tipo  | valor | pagou | para     | por | quando       |
      | g1 | gasto | 90    | Caio  | Ana, Bia | Ana | há 1 segundo |
    E que a Ana se inscreveu com o aparelho 1
    E que a Bia se inscreveu com o aparelho 9
    E que o Caio se inscreveu com o aparelho 7
    Quando o app avisa do lançamento "g1"
    Então o aviso vai para os aparelhos 7 e 9
    Quando o app avisa de novo do lançamento "g1"
    Então foram mandados 2 avisos no total

  Esquema do Cenário: lançamento velho, apagado ou inexistente não avisa
    Dado que os lançamentos do evento são:
      | id       | tipo      | valor | pagou | para | por | quando        |
      | gvelho   | gasto     | 20    | Bia   | Ana  | Bia | há 11 minutos |
      | gapagado | gasto     | 20    | Bia   | Ana  | Bia | há 1 segundo  |
      | pvelho   | pagamento | 5     | Bia   | Ana  | Bia | há 11 minutos |
    E que o lançamento "gapagado" foi apagado
    E que a Ana se inscreveu com o aparelho 1
    Quando o app avisa do lançamento "<id>"
    Então nenhum aviso foi mandado

    Exemplos:
      | id        |
      | gvelho    |
      | gapagado  |
      | pvelho    |
      | naoexiste |
