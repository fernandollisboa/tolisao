# language: pt
Funcionalidade: A linha dos itens
  Fechada, ela convida: "ver os 3 itens". Aberta, é o cabeçalho da lista, e fecha no mesmo lugar.
  Depois que a pessoa abre uma vez, vira só a contagem.

  Contexto:
    Dado o evento "bailedamada" com Fernando, Júlia, Lia, Mengla e Klinsmann
    E os gastos:
      | o quê    | valor  | pagou    | divide entre                            |
      | Airbnb   | 510,00 | Fernando | Fernando, Júlia, Lia, Mengla, Klinsmann |
      | Gasolina | 136,00 | Júlia    | Júlia, Lia, Mengla, Klinsmann           |
      | Janta    | 42,84  | Júlia    | Lia, Mengla                             |

  Cenário: convida até abrir uma vez
    Quando eu abro o evento como Lia
    Então a linha dos itens diz "ver os 3 itens"
    Quando eu toco na linha dos itens
    Então os itens aparecem
    E a linha dos itens diz "3 itens"
    Quando eu toco na linha dos itens
    Então os itens somem
    E a linha dos itens diz "3 itens"
    Quando eu troco pra Mengla
    Então a linha dos itens diz "ver os 3 itens"

  Cenário: o fim da lista mostra de onde vem a minha conta
    Cada item diz a minha parte, e a soma fecha com o que Minha conta diz: dá pra conferir sem perguntar no grupo.
    Quando eu abro o evento como Júlia
    E eu toco na linha dos itens
    Então o "Airbnb" diz "minha parte 102,00"
    E o fim da lista fecha a minha conta:
      | o quê       | valor     |
      | minha parte | 136,00    |
      | já paguei   | − 178,84  |
      | me devem    | R$ 42,84  |
