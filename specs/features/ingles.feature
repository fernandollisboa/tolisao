# language: pt
Funcionalidade: O app em inglês
  Lá fora ele se chama flat broke. Quem chega pelo link em inglês lê em inglês, com o valor sem moeda, e o
  aparelho lembra. Quem nunca pediu segue em português, mesmo com o celular em inglês.

  Contexto:
    Dado o evento "bailedamada" com Fernando, Júlia e Lia
    E o Fernando pagou R$ 90 dividido igual entre todo mundo

  Cenário: quem chega pelo link em inglês lê em inglês, e o aparelho lembra
    Quando eu abro o evento em inglês como Lia
    Então o pé da nota diz "theme: paper"
    Quando eu recarrego a página
    Então o pé da nota diz "theme: paper"
