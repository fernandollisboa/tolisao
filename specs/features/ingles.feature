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

  Cenário: em inglês o valor vai sem moeda e não tem pix
    Dado que o Fernando tem a chave pix "fernando@exemplo.com"
    Quando eu abro o evento em inglês como Lia
    Então o subtítulo diz "who do I owe?"
    E a minha linha diz que eu devo "30.00", só com o botão "✔ I paid"

  Cenário: quito em inglês
    Quando eu abro o evento em inglês como Lia
    E eu quito a primeira linha de Minha conta
    Então o pagamento "Lia → Fernando" está carimbado "PAID"

  Cenário: o link em inglês abre em inglês pra quem nunca escolheu, e o pé da nota troca
    Quando eu abro o endereço "en/?evento=bailedamada"
    Então o pé da nota diz "theme: paper"
    Quando eu troco a língua no pé da nota
    Então o pé da nota diz "tema: papel"

  Cenário: a plaquinha de mesa sai em inglês
    Quando eu abro a plaquinha de mesa em inglês
    Então a plaquinha se chama "flat broke"
