# language: pt
Funcionalidade: Ligar o aviso no celular
  Quem liga o 🔔 no app inscreve o aparelho no aviso. Só o dono do segredo daquele evento liga ou desliga o aviso
  de uma pessoa, e cada pessoa tem no máximo 5 aparelhos avisados.
  O que é protocolo (CORS, pedido torto, o segredo guardado) está em test/inscricao.test.mjs.

  Contexto:
    Dado a API no ar

  Cenário: ninguém de fora põe um aparelho no aviso da Ana
    Quando a Ana se inscreve com o aparelho 1
    E a Ana se inscreve com o aparelho 2
    E alguém sem o segredo da Ana tenta inscrever o aparelho 3 no aviso dela
    Então o aviso da Ana chega nos aparelhos 1 e 2

  Cenário: cada pessoa tem no máximo 5 aparelhos, sai o mais velho
    Quando a Ana se inscreve com os aparelhos de 1 a 7
    Então o aviso da Ana chega nos aparelhos de 3 a 7

  Cenário: só o próprio aparelho desliga o aviso
    Dado que a Ana se inscreveu com o aparelho 1
    Quando alguém sem o segredo da Ana tenta tirar o aparelho 1 do aviso dela
    Então o aviso da Ana chega no aparelho 1
    Quando a Ana tira o aparelho 1 do aviso
    Então o aviso da Ana não chega em aparelho nenhum
