# language: pt
Funcionalidade: Anotar um gasto
  O ✎ abre o formulário: valor, o quê, quem pagou e quem divide.
  Dá pra dividir igualmente ou em partes diferentes.

  # a mesma festa do acerto.feature, repetida de propósito: as contas daqui saem desta
  # tabela, e quem lê confere os números sem abrir outro arquivo
  # quem é e quanto gastou cada um está em specs/_festa.cjs, na forma desta tabela
  Contexto:
    Dado o evento de exemplo "bailedamada"

  Cenário: anotar pelo ✎ e o outro aparelho ver
    Quando eu abro o evento como Lia
    E eu anoto "Cerveja" de R$ 50,00 dividido igualmente
    Então o primeiro item da lista é "Cerveja" de 50,00
    E a lista fica separada em 2 dias
    E o ✎ continua chamando
    Quando eu abro o evento como Lia em outro aparelho
    Então o primeiro item da lista é "Cerveja" de 50,00

  # o sync baixa, mescla e grava a sala inteira: sem o if-match, a gravação passava por cima
  # do item que o outro aparelho gravou entre a baixada e a subida
  Cenário: outro aparelho grava no meio e os dois itens ficam
    Quando eu abro o evento como Lia
    E outro aparelho anota "Gelo" de R$ 20,00 bem na hora que eu gravo o "Cerveja"
    E eu anoto "Cerveja" de R$ 50,00 dividido igualmente
    E eu abro o evento como Fernando em outro aparelho
    Então a lista tem o "Cerveja" e o "Gelo"

  Cenário: o gasto anotado enquanto o anterior ainda grava sobe junto
    Com a rede lenta, o segundo gasto ficava só no aparelho até a próxima volta da nota,
    e, com o celular guardado no bolso, nem isso.
    Dado que a rede tá lenta
    Quando eu abro o evento como Lia
    E eu anoto "Cerveja" e depois "Gelo", os dois de R$ 20,00 divididos igualmente
    E eu guardo o celular no bolso
    E a rede melhora
    E eu abro o evento como Fernando em outro aparelho
    Então a lista tem o "Cerveja" e o "Gelo"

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
    Quando eu volto
    Então o anotar continua aberto com R$ 32,50 de "Uber"
    Quando eu salvo
    E eu anoto mesmo assim
    Então a lista tem 8 itens

  Cenário: desmarcar todos e marcar só quem foi
    Num rolê de muita gente, o Uber de dois não pede pra tirar os outros um por um.
    Quando eu abro o evento como Lia
    E eu toco no ✎
    E eu preencho R$ 30,00 de "Uber"
    E eu toco em "desmarcar todos"
    Então a frase de como está dividido diz "Quem divide esse?"
    Quando eu divido só com Lia e Mengla
    E eu salvo
    E eu toco no nome do "Uber"
    Então o "Uber" mostra quem divide: "÷2 (Lia, Mengla)"

  Cenário: dividir em partes diferentes
    Quando eu abro o evento como Júlia
    E eu anoto "Janta" de R$ 42,84 com R$ 18,87 pra Lia e R$ 23,97 pra Mengla
    Então o primeiro item da lista é "Janta" de 42,84
    E embaixo dele está escrito "Júlia pagou · Lia 18,87, Mengla 23,97"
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

  Cenário: apagar um item deixa ele recolhido no fim, riscado e com quem apagou
    Quando eu abro o evento como Lia
    E eu abro a lista de itens
    E eu apago o "Uber volta"
    Então o fim da lista diz "▸ 1 item apagado"
    E nenhum item aparece riscado
    E o total dos itens fica 707,82
    E falta pagar:
      | quem      | paga pra | valor  |
      | Mengla    | Fernando | 166,30 |
      | Lia       | Fernando | 142,21 |
      | Klinsmann | Fernando | 65,49  |
      | Klinsmann | Júlia    | 42,84  |
    Quando eu abro o evento como Fernando em outro aparelho
    E eu abro a lista de itens
    E eu abro os itens apagados
    Então o "Uber volta" aparece riscado, apagado por Lia

  Cenário: editar um item
    Quando eu abro o evento como Lia
    E eu abro a lista de itens
    E eu edito o "Uber volta"
    Então o formulário vem com R$ 32,50 de "Uber volta"
    Quando eu troco o valor pra R$ 40,00 e salvo
    Então o "Uber volta" fica de 40,00
    E nenhum item aparece riscado
    Quando eu abro o evento como Fernando em outro aparelho
    E eu abro a lista de itens
    Então o "Uber volta" fica de 40,00

  Cenário: quem não editou vê o que mudou desde a última visita
    Valor trocado calado muda o saldo de alguém sem rastro: o item editado diz quem mexeu e o que era.
    Dado que eu vi o evento pela última vez ontem
    E que a Lia trocou o valor do "Uber volta" pra R$ 40,00 em outro aparelho
    Quando eu abro o evento como Fernando
    E eu abro a lista de itens
    Então o "Uber volta" está marcado como mudou
    E o "Uber volta" diz "editado por Lia · era 32,50"
    Quando eu abro o evento como Lia em outro aparelho
    E eu abro a lista de itens
    Então o "Uber volta" não está marcado
    E o "Uber volta" diz "editado por Lia · era 32,50"

  Cenário: Esc fecha o anotar e o teclado volta pro ✎
    Quando eu abro o evento como Lia
    E eu toco no ✎
    E eu aperto Esc
    Então o anotar fecha
    E o ✎ fica com o foco

  Cenário: editar um item de partes diferentes volta com as partes
    Quando eu abro o evento como Lia
    E eu toco no ✎
    E eu preencho R$ 42,84 de "Pizza"
    E eu divido só entre Lia e Mengla, em partes diferentes
    E eu ponho R$ 18,87 pra Lia e R$ 23,97 pra Mengla
    E eu salvo
    E eu edito o "Pizza"
    Então as partes ficam:
      | pessoa | parte |
      | Lia    | 18,87 |
      | Mengla | 23,97 |
    E o formulário diz que fechou

  Cenário: a nota sincronizando não tira o campo de quem digita a parte
    Quando eu abro o evento como Lia
    E eu toco no ✎
    E eu preencho R$ 120,00 de "Airbnb"
    E eu toco na aba das partes diferentes
    E eu começo a digitar a parte do Fernando
    E a nota sincroniza
    Então o cursor continua na parte do Fernando

  Cenário: faltou alguém no gasto: põe ali mesmo, e já divide
    Quem esqueceu alguém procura no anotar, não no Quem vai?, que fica atrás do próprio nome.
    Quando eu abro o evento como Lia
    E eu toco no ✎
    E eu preencho R$ 50,00 de "Cerveja"
    E eu ponho a Bia no gasto
    E eu salvo
    E eu toco no nome do "Cerveja"
    Então o "Cerveja" mostra quem divide: "÷6 (Fernando, Júlia, Lia, Mengla, Klinsmann, Bia)"
    Quando eu abro o link do grupo
    Então a nota pergunta quem eu sou entre Fernando, Júlia, Lia, Mengla, Klinsmann e Bia

  Cenário: a nota sincronizando não tira o nome de quem está entrando
    Quando eu abro o evento como Lia
    E eu toco no ✎
    E eu começo a pôr a Bia no gasto
    E a nota sincroniza
    Então o cursor continua no nome da Bia

  Cenário: as ajudas de conta das partes diferentes
    O resto se divide igual num toque, quem sai da divisão leva a parte junto, e "o resto" põe numa pessoa só o que falta.
    Quando eu abro o evento como Lia
    E eu começo a anotar "Airbnb" de R$ 120,00 em partes diferentes, com R$ 40,00 pro Fernando
    E eu toco em "dividir o resto igual"
    Então as partes ficam:
      | pessoa    | parte |
      | Fernando  | 40,00 |
      | Júlia     | 20,00 |
      | Lia       | 20,00 |
      | Mengla    | 20,00 |
      | Klinsmann | 20,00 |
    E já dá pra anotar
    Quando eu tiro o Klinsmann da divisão
    Então o formulário diz que faltam R$ 20,00
    Quando eu apago a parte da Júlia e toco em "o resto" nela
    Então a parte da Júlia fica "40,00"
    E o formulário diz que fechou

  Cenário: qualquer um corrige o item, e ele continua de quem anotou
    No rolê quem viu o erro conserta na hora, sem caçar quem anotou. A linha diz quem anotou e quem mexeu.
    Dado que a Lia anotou o "Gasolina ida"
    Quando eu abro o evento como Fernando
    E eu abro a lista de itens
    E eu edito o "Gasolina ida"
    E eu troco o valor pra R$ 140,00 e salvo
    Então o "Gasolina ida" diz "anotado por Lia · editado por Fernando · era 136,00"
    E eu posso editar mas não excluir o "Gasolina ida"
    Quando eu abro o evento como Lia em outro aparelho
    E eu abro a lista de itens
    Então eu posso editar e excluir o "Gasolina ida"

  Regra: o próximo anotar começa limpo
    O que ficou do gasto anterior, editado ou anotado, não vaza pro próximo: nem as partes, nem quem pagou.

    Exemplo: desistir da edição não suja o próximo anotar
      Nem quem pagou: o item que eu anotei pela Mengla não deixa ela como pagadora do próximo.
      Dado que a Lia anotou um "Pastel" de R$ 12,00 que a Mengla pagou
      Quando eu abro o evento como Lia
      E eu abro a lista de itens
      E eu edito o "Pastel"
      E eu fecho o anotar
      E eu toco no ✎
      Então o formulário vem vazio, pra anotar
      E quem pagou é a Lia

    Exemplo: as partes do gasto anterior não voltam
      Quando eu abro o evento como Lia
      E eu anoto "Janta" de R$ 42,84 com R$ 18,87 pra Lia e R$ 23,97 pra Mengla
      E eu toco no ✎
      E eu toco na aba das partes diferentes
      Então todo mundo divide, com as partes vazias

  Regra: o item é de quem anotou, mesmo depois de trocar de nome
    Qualquer um edita, mas só quem anotou exclui o item. Trocar de nome no Quem vai? não tira isso de ninguém,
    e quem chega depois com o nome antigo não ganha os itens de outra pessoa.

    Exemplo: quem trocou de nome continua dona do que anotou
      Dado que a Lia anotou o "Gasolina ida"
      E que a Lia trocou o nome pra Liazinha
      Quando eu abro o evento como Liazinha
      E eu abro a lista de itens
      Então o "Gasolina ida" diz que foi anotado por Liazinha
      E eu posso editar e excluir o "Gasolina ida"
      Quando eu edito o "Gasolina ida"
      E eu troco o valor pra R$ 140,00 e salvo
      Então o "Gasolina ida" fica de 140,00

    Exemplo: quem chega com o nome antigo não ganha os itens de ninguém
      Dado que a Lia anotou o "Gasolina ida"
      E que a Lia trocou o nome pra Liazinha
      E que entrou na turma outra Lia
      Quando eu abro o evento como Lia
      E eu abro a lista de itens
      Então eu posso editar mas não excluir o "Gasolina ida"
      E o "Gasolina ida" diz que foi anotado por Liazinha
