# language: pt
Funcionalidade: Meus eventos
  O aparelho lembra dos eventos em que você entrou, com o seu saldo em cada um,
  contado da cópia guardada. Não tem "sair": o evento só sai da lista pelo ✕,
  e só deste aparelho. O banco continua sem deixar listar nada.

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
    E eu entro no evento "praia" como Lia
    E eu toco no nome do evento
    Então a lista de eventos é:
      | churras | há 3 dias |
      | praia   | há 5 dias |

  Cenário: a data da lista vem do banco, mesmo do que mudou em outro aparelho
    Dado que o "churras" mudou pela última vez há 3 dias
    E que o "praia" mudou pela última vez há 5 dias
    Quando eu abro o evento "churras" como Lia
    E eu entro no evento "praia" como Lia
    E alguém mexe no "churras" ontem, em outro aparelho
    E eu toco no nome do evento
    Então a lista de eventos é:
      | churras | ontem     |
      | praia   | há 5 dias |

  Cenário: os eventos em que entrei ficam no cartão do evento, com o meu saldo
    Quando eu abro o evento "churras" como Lia
    E eu entro no evento "praia" como Lia
    E eu toco no nome do evento
    Então o cartão mostra:
      """
      TÔ LISA
      quem me deve?
      MEUS EVENTOS
      PRAIA
      R$ 100,00
      ✕
      sou Lia · 2 pessoas
      agora
      CHURRAS
      R$ 30,00
      ✕
      sou Lia · 3 pessoas
      agora
      me devem
      R$ 100,00
      eu devo
      R$ 30,00
      OUTRO EVENTO
      BORA
      VOLTAR
      """
    E o saldo do "praia" é verde
    E o saldo do "churras" é vermelho
    Quando eu toco no "churras" da lista
    Então o endereço termina em "?evento=churras"
    E o cabeçalho diz "sou Lia"

  Cenário: o endereço sem código é a lista de eventos
    Quando eu abro o evento "churras" como Lia
    E eu abro o site sem código
    Então o cartão mostra:
      """
      TÔ LISA
      pra quem eu devo?
      MEUS EVENTOS
      CHURRAS
      R$ 30,00
      ✕
      sou Lia · 3 pessoas
      agora
      OUTRO EVENTO
      BORA
      """
    E o código do evento não pega o foco sozinho
    Quando eu colo o link do "praia" no campo do código
    Então o endereço termina em "?evento=praia"
    Quando eu abro o site sem código
    E eu toco no "churras" da lista
    Então o endereço termina em "?evento=churras"
    E o cabeçalho diz "sou Lia"

  Cenário: dá pra ir pra outro evento direto do cartão do evento
    O cartão do evento tem o mesmo campo da tela inicial: não precisa voltar pra ela.
    Quando eu abro o evento "churras" como Lia
    E eu toco no nome do evento
    E eu colo o link do "praia" no cartão do evento
    Então o endereço termina em "?evento=praia"
    E o nome do evento no cabeçalho é "praia"

  Cenário: o ✕ esquece o evento só da lista, e ele volta lembrando quem eu sou
    Quando eu abro o evento "churras" como Lia
    E eu entro no evento "praia" como Lia
    E eu toco no nome do evento
    E eu toco no ✕ do "churras"
    Então o site pergunta "Esquecer churras?" com o botão vermelho
    Quando eu confirmo
    Então a lista do cartão tem só "praia"
    Quando eu entro no evento "churras"
    Então o cabeçalho diz "sou Lia"

  Cenário: esquecer o evento aberto leva pro cartão do código
    Quando eu abro o evento "churras" como Lia
    E eu toco no nome do evento
    E eu toco no ✕ do "churras"
    E eu confirmo, e a página recarrega
    Então aparece o cartão do código
    E a lista de eventos está vazia

  Cenário: a tela inicial também esquece evento
    Quando eu abro o evento "churras" como Lia
    E eu entro no evento "praia" como Lia
    E eu abro o site sem código
    E eu toco no ✕ do "churras"
    Então o site pergunta "Esquecer churras?" com o botão vermelho
    Quando eu confirmo
    Então a lista do cartão tem só "praia"

  Cenário: o que mudou em outro aparelho entra no saldo da lista e no extrato
    Com dois eventos ou mais, o extrato fecha a lista, como o total da nota: o que me devem e o que eu devo,
    cada um na sua linha (um não desconta o outro). O subtítulo de cima segue a soma.
    Quando eu abro o evento "praia" como Lia
    E eu entro no evento "churras" como Lia
    E a Mengla paga R$ 100,00 pra Lia no "praia", em outro aparelho
    E eu toco no nome do evento
    Então o saldo do "praia" na lista é "quite"
    E o extrato embaixo da lista é:
      | eu devo       | R$ 30,00  | vermelho |
      | já me pagaram | R$ 100,00 | cinza    |
    E o subtítulo da lista diz "pra quem eu devo?"

  Cenário: o extrato soma o que já me pagaram, em todos os eventos
    Ver quanto dinheiro já voltou dá gosto. Conta até o evento quitado; perdoar não é receber,
    e o que eu paguei não entra. Só o me devem e o eu devo têm cor: é o que ainda falta, o resto é história.
    Dado que a Mengla já pagou R$ 60,00 pra Lia no "praia"
    E que a Lia já perdoou os R$ 40,00 da Mengla no "praia"
    E que a Lia já pagou R$ 30,00 pra Júlia no "churras"
    Quando eu abro o evento "churras" como Lia
    E eu entro no evento "praia" como Lia
    E eu toco no nome do evento
    Então o extrato embaixo da lista é:
      | já me pagaram | R$ 60,00 | cinza |

  Cenário: evento parado em que me devem diz há quanto tempo está parado
    Uma semana sem mudança e com dinheiro pra receber: no lugar da data, a lista lembra de cobrar.
    O evento parado em que eu devo fica só com a data.
    Dado que o "churras" mudou pela última vez há 10 dias
    E que o "praia" mudou pela última vez há 12 dias
    Quando eu abro o evento "churras" como Lia
    E eu entro no evento "praia" como Lia
    E eu toco no nome do evento
    Então a lista de eventos é:
      | churras | há 1 semana |
      | praia   | há 12 dias  |

  Cenário: com a lista cheia, evento quite há um dia desce pros quitados antigos
    Com três eventos ou mais, quem já acertou tudo sai do caminho, recolhido no fim da lista.
    O evento aberto fica sempre à vista.
    Dado o evento "bar" com Lia e Júlia
    E que o "bar" mudou pela última vez há 2 dias
    Quando eu abro o evento "churras" como Lia
    E eu entro no evento "praia" como Lia
    E eu entro no evento "bar" como Lia
    E eu entro no evento "churras" como Lia
    E eu toco no nome do evento
    Então a lista à vista tem "churras" e "praia"
    E embaixo diz "1 quitado antigo", com o "bar" dentro

  Cenário: com poucos eventos, o quitado fica à vista pra sempre
    Lista curta não atrapalha: o evento antigão continua lá, guardado.
    Dado que a Mengla já pagou R$ 100,00 pra Lia
    E que o "praia" mudou pela última vez há 30 dias
    Quando eu abro o evento "churras" como Lia
    E eu entro no evento "praia" como Lia
    E eu entro no evento "churras" como Lia
    E eu toco no nome do evento
    Então a lista à vista tem "churras" e "praia"

  Cenário: a cobrança de evento parado muda o tom
    Dado que o "churras" mudou pela última vez há 10 dias
    Quando eu abro o evento "churras" como Lia
    E eu toco em enviar
    Então o zap abre com a mensagem:
      """
      👀 lembra do *churras*? faz 10 dias e ainda tem R$ 60,00 pendurado…

      👉 pra *Júlia*
      • Fernando e Lia: R$ 30,00 cada

      tudo aqui 👉 {site}/sextou/?evento=churras
      """

  Cenário: depois de um mês parado, quem cobra é a diva
    Dado que o "churras" mudou pela última vez há 40 dias
    Quando eu abro o evento "churras" como Lia
    E eu toco em enviar
    Então a mensagem do zap começa com "💅 meu bem, o *churras* faz 40 dias e tem R$ 60,00 pendurado. fiado tem limite, viu?"

  Cenário: o nome de um evento da lista que sumiu do banco não cria outro sem perguntar
    Quem digita o nome de um evento que já teve quer aquele evento: um novo em silêncio esconderia que ele sumiu.
    Dado que neste aparelho eu sou Lia no "praia"
    E que o "praia" sumiu do banco
    E que eu abro o site sem evento
    Quando eu digito o código "praia"
    Então o site pergunta se é um evento novo

  Regra: com o app instalado, a bolinha no ícone diz quantos acertos faltam
    Conta as linhas do acerto que são minhas, devendo ou recebendo, em todos os eventos do aparelho.
    Só o número: a bolinha nunca mostra dinheiro.

    Exemplo: a bolinha soma os acertos de todos os meus eventos
      Dado que meu celular mostra bolinha no ícone do app
      Quando eu abro o evento "churras" como Lia
      E eu entro no evento "praia" como Lia
      Então a bolinha no ícone diz 2

    Exemplo: tudo acertado, a bolinha some
      Dado que meu celular mostra bolinha no ícone do app
      E que a Mengla já pagou R$ 100,00 pra Lia
      Quando eu abro o evento "praia" como Lia
      E eu entro no evento "churras" como Lia
      E eu quito a primeira linha de Minha conta
      Então a bolinha some do ícone

    Exemplo: o evento esquecido sai da bolinha
      Dado que meu celular mostra bolinha no ícone do app
      Quando eu abro o evento "churras" como Lia
      E eu entro no evento "praia" como Lia
      E eu abro o site sem código
      E eu toco no ✕ do "churras"
      E eu confirmo
      Então a bolinha no ícone diz 1
