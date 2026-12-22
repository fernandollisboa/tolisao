# language: pt
Funcionalidade: O que fica guardado no aparelho
  Sem cadastro, quem você é e a sua chave pix ficam no próprio celular:
  recarregou ou atualizou o site, continua tudo seu.

  Contexto:
    Dado o evento "bailedamada" com Fernando, Júlia e Lia
    E os gastos:
      | o quê  | valor  | pagou | divide entre          |
      | Airbnb | 300,00 | Júlia | Fernando, Júlia, Lia  |

  Cenário: o Fernando chega no admin pela tela inicial, sem pedir nada
    Dado que neste aparelho eu me chamo "Fernando"
    E que eu abro o site sem evento
    Então a tela inicial tem o botão do admin

  Cenário: quem não é o Fernando não vê o admin, nem testando tudo
    Dado que eu pedi pra testar tudo
    E que neste aparelho eu me chamo "Júlia"
    E que eu abro o site sem evento
    Então a tela inicial não tem o botão do admin

  Cenário: quem já usava o site continua sendo quem era, e dono da própria chave
    O site mudou o jeito de guardar as coisas no celular: quem já usava não pode perder a chave pix,
    senão nunca mais troca ela.
    Dado que este aparelho é do tempo de antes, como Fernando, dono da chave pix "fernando@exemplo.com"
    Quando eu abro o evento
    Então o cabeçalho diz "sou Fernando"
    E o cartão de quem é você mostra a minha chave "fernando@exemplo.com"

  Cenário: a chave que eu cadastro continua minha depois de recarregar
    Quando eu abro o evento como Júlia
    E eu cadastro a chave pix "julia@exemplo.com"
    Então aparece o aviso "Pix salvo. Agora é só esperar cair."
    Quando eu recarrego a página
    Então o cabeçalho diz "sou Júlia"
    E o cartão de quem é você mostra a minha chave "julia@exemplo.com"

  Cenário: o último evento de antes da lista aparece nela
    Dado que este aparelho é do tempo de antes da lista, com o "bailedamada" aberto por último, como Lia
    E que eu abro o site sem evento
    Então a lista do cartão tem só "bailedamada"
    E o "bailedamada" volta pra lista, comigo como Lia
