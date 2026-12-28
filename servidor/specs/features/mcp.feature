# language: pt
Funcionalidade: Dividir a conta conversando com o Claude
  Quem liga o tô lisa no Claude cria o evento, anota gasto e vê a conta sem sair da conversa.
  O link do evento é a senha, como no site. O Claude pode entender errado: por isso ele nunca adivinha quem é a pessoa,
  pergunta quando o gasto parece repetido, e pagamento e pix continuam só no site.
  Os pedidos tortos, o centavo e duas pessoas anotando juntas estão em test/mcp.test.mjs.

  Contexto:
    Dado a API no ar

  Cenário: o evento criado na conversa já vem com a turma e o link
    Quando eu peço pro Claude criar o evento "praia" com Ana, Bia e Caio
    Então o Claude me dá um link que abre o evento "praia" com Ana, Bia e Caio

  Cenário: o gasto anotado na conversa entra na conta
    Dado o evento "praia" do Claude com Ana, Bia e Caio
    Quando eu peço pro Claude anotar 100 de "gasolina" que a Ana pagou
    Então o Claude me mostra que falta pagar:
      | quem | pra quem | valor |
      | Bia  | Ana      | 33,34 |
      | Caio | Ana      | 33,34 |

  Cenário: o gasto que a Bia anotou na conversa avisa os outros, e não ela
    Dado o evento "praia" do Claude com Ana, Bia e Caio
    E que a Ana, a Bia e o Caio ligaram o aviso do evento, nos aparelhos 1, 2 e 3
    Quando a Bia pede pro Claude anotar 90 de "gasolina" que a Ana pagou
    Então o aviso vai para os aparelhos 1 e 3

  Cenário: nome que não está no evento não é adivinhado
    Dado o evento "praia" do Claude com Ana, Bia e Caio
    Quando eu peço pro Claude anotar 100 de "gasolina" que a Carla pagou
    Então o Claude me diz que "Carla" não está no evento, e quem está: Ana, Bia e Caio
    E o Claude me mostra que não falta pagar nada

  Cenário: o mesmo gasto pedido duas vezes só entra com a minha confirmação
    Dado o evento "praia" do Claude com Ana e Bia
    E que eu pedi pro Claude anotar 100 de "gasolina" que a Ana pagou
    Quando eu peço pro Claude anotar 100 de "posto" que a Ana pagou
    Então o Claude me pergunta se não é a "gasolina" já anotada
    Quando eu confirmo que é outro gasto
    Então o Claude me mostra que falta pagar:
      | quem | pra quem | valor  |
      | Bia  | Ana      | 100,00 |
