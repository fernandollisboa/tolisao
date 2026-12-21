# language: pt
Funcionalidade: Entrar com a digital
  A lista de eventos do aparelho (código e quem sou eu em cada um) fica guardada atrás de uma passkey.
  Noutro celular, ou depois de limpar o navegador, a digital devolve a lista. O segredo do pix nunca vem pra cá.
  A segurança da passkey (assinatura, desafio, origem, contador, pedido torto) está em test/digital.test.mjs.

  Contexto:
    Dado a API no ar
    E que meu celular tem uma digital

  Cenário: guardar e entrar: a lista volta com quem sou eu em cada evento
    Dado que a digital guardou os eventos:
      | código         | eu  |
      | churras-k7f3q9 | ana |
      | praia-x1y2z3   |     |
    Quando eu entro com a digital
    Então voltam os eventos:
      | código         | eu  |
      | churras-k7f3q9 | ana |
      | praia-x1y2z3   |     |

  Cenário: a digital de outro celular não traz os meus eventos
    Dado que a digital guardou os eventos:
      | código         | eu  |
      | churras-k7f3q9 | ana |
    Quando outro celular tenta entrar com a minha digital
    Então nenhum evento volta

  Cenário: guardar de novo junta a lista, e o "eu" novo vence
    Dado que a digital guardou os eventos:
      | código         | eu  |
      | churras-k7f3q9 | ana |
      | praia-x1y2z3   |     |
    Quando eu guardo de novo, já com a digital cadastrada, os eventos:
      | código       | eu   |
      | praia-x1y2z3 | bia  |
      | bar-a1b2c3   | caio |
    E eu entro com a digital
    Então voltam os eventos:
      | código         | eu   |
      | churras-k7f3q9 | ana  |
      | praia-x1y2z3   | bia  |
      | bar-a1b2c3     | caio |
