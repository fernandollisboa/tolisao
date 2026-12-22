# language: pt
Funcionalidade: A mesma turma em outro evento
  Quem racha sempre com a mesma gente não digita todo mundo de novo: o evento
  novo traz a turma de um evento meu, e as pessoas continuam sendo as mesmas.
  Assim o aparelho também sabe dizer quem eu sou num evento que eu ainda não abri.

  Contexto:
    Dado o evento "churras" com Fernando, Júlia e Lia
    E os gastos:
      | o quê  | valor | pagou | divide entre         |
      | Carvão | 90,00 | Júlia | Fernando, Júlia, Lia |

  Regra: o evento novo traz a turma de um evento meu

    Exemplo: as mesmas pessoas, menos quem não vai, e nenhum gasto
      Dado que neste aparelho eu sou Lia no "churras"
      E que eu abro o site sem evento
      Quando eu crio o evento "praia"
      E eu trago a turma do "churras" sem o Fernando
      E eu continuo
      Então o cabeçalho diz "sou Lia"
      E a turma é Júlia e Lia
      Quando a Júlia abre o evento no celular dela, que já conhece ela do "churras"
      Então o cabeçalho diz "sou Júlia"
      E o evento novo não tem nenhum gasto

    Exemplo: a minha chave pix vem junto, a dos outros não
      A chave dos outros ficaria presa neste aparelho: só quem cadastra troca.
      Dado que neste aparelho eu sou Lia no "churras"
      E a Júlia tem a chave pix "julia@exemplo.com"
      E que eu já usei a chave pix "lia@exemplo.com" em outro evento
      E que eu abro o site sem evento
      Quando eu crio o evento "praia"
      E eu trago a turma do "churras"
      E eu continuo
      Então o cartão de quem é você mostra a minha chave "lia@exemplo.com"
      Quando eu troco pra Júlia
      Então o cartão de quem é você só oferece cadastrar uma chave

    Exemplo: o evento quitado chama o próximo rolê, já com a turma
      Quem acabou de acertar a conta tá a um toque de rachar de novo com a mesma gente.
      Dado que o Fernando já pagou R$ 30,00 pra Júlia
      E que a Lia já pagou R$ 30,00 pra Júlia
      Quando eu abro o evento como Lia
      E eu chamo o próximo rolê de "praia"
      E eu trago a turma toda
      E eu continuo
      Então o cabeçalho diz "sou Lia"
      E a turma é Fernando, Júlia e Lia
      E o evento novo não tem nenhum gasto

  Regra: quem não disse quem é já entra como a pessoa que o aparelho conhece
    Ninguém responde de novo o que o aparelho já sabe: o "sou Lia" do cabeçalho troca num toque.

    Exemplo: a pessoa que eu já sou na turma de outro evento
      Dado que neste aparelho eu sou Lia no "churras"
      E o evento "praia" com Lia e Mengla
      Quando eu abro o evento "praia"
      Então o cabeçalho diz "sou Lia"
      E nenhum cartão abre

    Exemplo: quem eu fui num evento só, o aparelho pergunta
      Dado que este aparelho foi Lia em 1 evento
      Quando eu abro o evento "churras"
      Então o cartão pergunta "Você é Lia?"
      Quando eu digo que sou
      Então o cabeçalho diz "sou Lia"

    Exemplo: disse que não sou, e ele não pergunta de novo
      Dado que este aparelho foi Lia em 1 evento
      Quando eu abro o evento "churras"
      E eu digo que não sou
      E eu abro o evento "churras"
      Então nenhum cartão abre
