# language: pt
Funcionalidade: Ver meus eventos fora do app com o código pessoal
  Quem cria um código em Meus eventos vê, no Claude ou num widget, quem deve pra ela e pra quem ela deve, em todos os
  eventos de uma vez. O código só lê: ninguém anota, paga ou vê pix com ele. E dá pra cancelar.
  Quem pode trocar a lista, o que fica guardado e o evento que não respondeu estão em test/leitura.test.mjs.

  Contexto:
    Dado a API no ar
    E o evento "praia" do Claude com Lia, Ana e Bia
    E que eu pedi pro Claude anotar 90 de "casa" que a Lia pagou
    E que a Lia criou o código pessoal dela, com o "praia" na lista

  Cenário: o Claude mostra quem deve pra mim com o meu código
    Quando a Lia dá o código dela pro Claude
    Então o Claude mostra pra Lia:
      | evento | quem me deve | valor |
      | praia  | Ana          | 30,00 |
      | praia  | Bia          | 30,00 |
    E a soma do que devem pra Lia é 60,00

  Cenário: o gasto novo entra sem mexer no código
    Quando eu peço pro Claude anotar 30 de "gelo" que a Ana pagou
    E a Lia dá o código dela pro Claude
    Então a soma do que devem pra Lia é 50,00

  Cenário: depois de cancelado, o código não mostra mais nada
    Quando a Lia cancela o código dela
    E a Lia dá o código dela pro Claude
    Então o Claude diz que esse código não vale
