# language: pt
Funcionalidade: A galera de sempre
  Nem todo rolê é com a mesma turma: o evento novo junta gente de eventos diferentes,
  e quem já rachou comigo vem num toque, continuando a ser a mesma pessoa.
  Ainda é protótipo: só aparece pra quem pediu pra testar.

  Contexto:
    Dado o evento "churras" com Fernando, Júlia e Lia
    E que neste aparelho eu sou Lia no "churras"
    E o evento "show" com Lia e Charles
    E que neste aparelho eu sou Lia no "show"

  Regra: pra quem pediu pra testar, a galera dos meus eventos vem num toque

    Contexto:
      Dado que eu pedi pra testar a galera de sempre
      E que eu abro o site sem evento

    Exemplo: uma pessoa de cada evento, e cada uma é a mesma de lá
      Quando eu crio o evento "praia"
      E eu ponho Júlia e Charles da galera de sempre
      E eu continuo
      Então a turma é Júlia e Charles
      Quando a Júlia abre o evento no celular dela, que já conhece ela do "churras"
      Então o cabeçalho diz "sou Júlia"
      Quando o Charles abre o evento no celular dele, que já conhece ele do "show"
      Então o cabeçalho diz "sou Charles"

    Exemplo: quem racha mais vem primeiro, e quem já está na lista sai da galera
      Quando eu crio o evento "praia"
      E eu ponho Fernando na lista
      Então a galera de sempre é Lia, Júlia e Charles

    Exemplo: escrevendo o nome, a galera fica só com quem bate
      Quando eu crio o evento "praia"
      E eu começo a escrever "cha" no Quem vai?
      Então a galera de sempre é Charles
