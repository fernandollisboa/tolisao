# language: pt
Funcionalidade: Meus eventos
  O aparelho lembra dos eventos em que você entrou, com o seu saldo em cada um.
  Não tem "sair": o evento só sai da lista pelo ✕, e só deste aparelho.
  A lista é só do aparelho: ninguém de fora vê em que eventos você entrou.

  Contexto:
    Dado o evento "churras" com Fernando, Júlia e Lia
    E os gastos:
      | o quê  | valor | pagou | divide entre         |
      | Carvão | 90,00 | Júlia | Fernando, Júlia, Lia |
    E o evento "praia" com Lia e Mengla
    E os gastos:
      | o quê | valor  | pagou | divide entre |
      | Casa  | 200,00 | Lia   | Lia, Mengla  |

  Cenário: a lista vem pela última mudança no evento, e só abrir não sobe ele
    Dado que o "churras" mudou pela última vez há 3 dias
    E que o "praia" mudou pela última vez há 5 dias
    Quando eu abro o evento "churras" como Lia
    E eu abro o evento "praia" como Lia
    E eu toco no nome do evento
    Então a lista de eventos é:
      | churras | há 3 dias |
      | praia   | há 5 dias |

  Cenário: a lista sabe do que mudou em outro aparelho
    Dado que o "churras" mudou pela última vez há 3 dias
    E que o "praia" mudou pela última vez há 5 dias
    Quando eu abro o evento "churras" como Lia
    E eu abro o evento "praia" como Lia
    E alguém mexe no "churras" ontem, em outro aparelho
    E eu toco no nome do evento
    Então a lista de eventos é:
      | churras | ontem     |
      | praia   | há 5 dias |

  Cenário: os eventos em que entrei ficam no cartão do evento, com o meu saldo
    Quando eu abro o evento "churras" como Lia
    E eu abro o evento "praia" como Lia
    E eu toco no nome do evento
    Então a lista de eventos, com o meu saldo, é:
      | praia   | R$ 100,00 | verde    |
      | churras | R$ 30,00  | vermelho |
    Quando eu toco no "churras" da lista
    Então o endereço termina em "?evento=churras"
    E o cabeçalho diz "sou Lia"

  Cenário: o endereço sem código é a lista de eventos
    Quando eu abro o evento "churras" como Lia
    E eu abro o site sem código
    Então a lista de eventos, com o meu saldo, é:
      | churras | R$ 30,00 | vermelho |
    E o código do evento não pega o foco sozinho
    Quando eu colo o link do "praia" no campo do código
    Então o endereço termina em "?evento=praia"

  Cenário: o ✕ esquece o evento só da lista, e ele volta lembrando quem eu sou
    Quando eu abro o evento "churras" como Lia
    E eu abro o evento "praia" como Lia
    E eu toco no nome do evento
    E eu toco no ✕ do "churras"
    Então o site pergunta "Esquecer churras?" com o botão vermelho
    Quando eu confirmo
    Então a lista do cartão tem só "praia"
    Quando eu abro o evento "churras"
    Então o cabeçalho diz "sou Lia"

  Cenário: esquecer o evento aberto leva pro cartão do código
    Quando eu abro o evento "churras" como Lia
    E eu toco no nome do evento
    E eu toco no ✕ do "churras"
    E eu confirmo, e a página recarrega
    Então aparece o cartão do código
    E a lista de eventos está vazia

  Cenário: o que mudou em outro aparelho entra no saldo da lista e no extrato
    Com dois eventos ou mais, o extrato fecha a lista, como o total da nota: o que me devem e o que eu devo,
    cada um na sua linha (um não desconta o outro). O subtítulo de cima segue a soma.
    Quando eu abro o evento "praia" como Lia
    E eu abro o evento "churras" como Lia
    E a Mengla paga R$ 100,00 pra Lia no "praia", em outro aparelho
    E eu toco no nome do evento
    Então o saldo do "praia" na lista é "quite"
    E o extrato embaixo da lista é:
      | eu devo       | R$ 30,00  | vermelho |
      | já me pagaram | R$ 100,00 | cinza    |
    E o subtítulo da lista diz "pra quem eu devo?"

  Cenário: com a lista cheia, evento quite há um dia desce pros quitados antigos
    Com três eventos ou mais, quem já acertou tudo sai do caminho, recolhido no fim da lista.
    O evento aberto fica sempre à vista.
    Dado o evento "bar" com Lia e Júlia
    E que o "bar" mudou pela última vez há 2 dias
    Quando eu abro o evento "churras" como Lia
    E eu abro o evento "praia" como Lia
    E eu abro o evento "bar" como Lia
    E eu abro o evento "churras" como Lia
    E eu toco no nome do evento
    Então a lista à vista tem "churras" e "praia"
    E embaixo diz "1 quitado antigo", com o "bar" dentro

  Cenário: o nome de um evento da lista que sumiu não cria outro sem perguntar
    Quem digita o nome de um evento que já teve quer aquele evento: um novo em silêncio esconderia que ele sumiu.
    Dado que neste aparelho eu sou Lia no "praia"
    E que o "praia" sumiu
    E que eu abro o site sem evento
    Quando eu digito o código "praia"
    Então o site pergunta se é um evento novo

  Regra: o código pessoal mostra meus eventos fora daqui, só pra ler
    Um toque em "Meus eventos" cria um código, que um widget usa pra ver quem me deve. Dá pra copiar e cancelar.
    O que o código mostra está em servidor/specs/features/codigo.feature.

    Exemplo: crio o código e ele fica à mão pra copiar de novo
      Dado que neste aparelho eu sou Lia no "churras"
      Quando eu abro o tô lisa
      E eu crio meu código pessoal
      E eu copio meu código pessoal
      Então o código copiado é o que está na tela
      Quando eu abro o site sem código
      Então meu código pessoal continua o mesmo

    Exemplo: cancelo o código, e só depois de confirmar
      Dado que neste aparelho eu sou Lia no "churras"
      Quando eu abro o tô lisa
      E eu crio meu código pessoal
      E eu cancelo meu código pessoal
      Então o site pergunta "Cancelar o código?" com o botão vermelho
      Quando eu confirmo
      Então aparece o aviso "Código cancelado. Em até 1 minuto ele para de funcionar."
      E o site oferece criar um código

  Regra: com o app instalado, a bolinha no ícone diz quantos acertos faltam
    Conta as linhas do acerto que são minhas, devendo ou recebendo, em todos os eventos do aparelho.
    Só o número: a bolinha nunca mostra dinheiro.

    Exemplo: a bolinha soma os acertos de todos os meus eventos
      Dado que meu celular mostra bolinha no ícone do app
      Quando eu abro o evento "churras" como Lia
      E eu abro o evento "praia" como Lia
      Então a bolinha no ícone diz 2

    Exemplo: tudo acertado, a bolinha some
      Dado que meu celular mostra bolinha no ícone do app
      E que a Mengla já pagou R$ 100,00 pra Lia
      Quando eu abro o evento "praia" como Lia
      E eu abro o evento "churras" como Lia
      E eu quito a primeira linha de Minha conta
      Então a bolinha some do ícone

    Exemplo: o evento esquecido sai da bolinha
      Dado que meu celular mostra bolinha no ícone do app
      Quando eu abro o evento "churras" como Lia
      E eu abro o evento "praia" como Lia
      E eu abro o site sem código
      E eu toco no ✕ do "churras"
      E eu confirmo
      Então a bolinha no ícone diz 1
