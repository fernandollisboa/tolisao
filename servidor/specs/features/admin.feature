# language: pt
Funcionalidade: Painel do dono
  O tolisa.com.br/admin mostra ao dono as visitas e os códigos de evento que dá pra recuperar, e tem um botão
  que testa o aviso no aparelho dele. A chave do painel vai no corpo do pedido, nunca no endereço.
  Os secrets, o acesso de leitura e o resumo das visitas por dia estão em test/admin.test.mjs.

  Contexto:
    Dado a API no ar
    E que o painel do dono está ligado

  Cenário: com a chave certa o dono vê as visitas e os códigos recuperáveis
    Dado que o site teve 4 visitas ontem e 2 hoje
    E que um aparelho guardou na digital o evento "aspirador-k7f3q9"
    Quando eu entro no painel com a chave certa
    Então o painel mostra 2 visitas hoje e 6 na semana
    E os códigos recuperáveis são "aspirador-k7f3q9"

  Cenário: chave errada não abre o painel
    Quando eu entro no painel com a chave "quase-a-chave-mas-nao"
    Então o painel não abre

  Regra: o botão de testar o aviso
    O dono testa o aviso no próprio aparelho: chega de verdade, e o painel diz, de cada evento em que o aparelho
    está inscrito, o que a diva faria hoje às 19h.

    Esquema do Cenário: o teste chega no aparelho e diz o que a diva faria hoje
      Dado um evento parado em que a Ana pagou R$ 30 dividido com a Bia e ninguém mexe há <dias> dias
      E que a <quem> se inscreveu com o aparelho 1
      Quando eu testo o aviso no aparelho 1
      Então o aviso vai só para o aparelho 1
      E o teste diz que no "churras" a <quem>: "<diz>"

      Exemplos:
        | dias | quem | diz                                               |
        | 8    | Ana  | hoje ia o lembrete do evento parado               |
        | 3    | Ana  | mexido há 3 dias: o lembrete espera 7 dias parado |
        | 8    | Bia  | nada a receber aqui                               |

    Cenário: depois do lembrete da semana, o teste diz que a diva não manda de novo
      Dado um evento parado em que a Ana pagou R$ 30 dividido com a Bia e ninguém mexe há 8 dias
      E que a Ana se inscreveu com o aparelho 1
      E que a diva já cobrou às 19h
      Quando eu testo o aviso no aparelho 1
      Então o teste diz que no "churras" a Ana: "já lembrou nesta semana"

    Cenário: aparelho que não está em evento nenhum ainda recebe o teste
      Quando eu testo o aviso no aparelho 7
      Então o aviso vai só para o aparelho 7
      E o teste diz que o aparelho não está inscrito em evento nenhum
