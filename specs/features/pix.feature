# language: pt
Funcionalidade: Cadastrar a chave pix
  Chave aleatória, e-mail, celular ou CPF; o CPF só depois de um aviso, que todo mundo com o link vê a chave. Quem cadastra guarda um segredo no aparelho,
  e só esse aparelho consegue trocar ou apagar a chave depois, no cartão de quem é você.

  Contexto:
    Dado o evento "bailedamada" com Fernando, Júlia, Lia, Mengla e Klinsmann
    E os gastos:
      | o quê        | valor  | pagou    | divide entre                            |
      | Airbnb       | 510,00 | Fernando | Mengla, Lia, Fernando, Júlia, Klinsmann |
      | Gasolina ida | 136,00 | Júlia    | Mengla, Lia, Fernando, Júlia            |

  Esquema do Cenário: <tipo> não passa
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "<chave>"
    Então o cartão barra a chave em vermelho
    Quando eu volto a digitar
    Então o vermelho sai
    Quando eu troco a chave por "fernando@exemplo.com"
    Então o cartão fecha

    Exemplos:
      | tipo               | chave            |
      | telefone fixo      | (83) 3222-1234   |
      | e-mail sem o ponto | fernando@exemplo |
      | CPF que não fecha  | 123.456.789-00   |

  Esquema do Cenário: <tipo> passa
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "<chave>"
    Então aparece o aviso "Pix salvo. Agora é só esperar cair."
    E o cartão fecha
    E o banco guarda a chave do Fernando "<fica>"
    E o cabeçalho diz "sou Fernando"

    Exemplos:
      | tipo            | chave                                | fica                                 |
      | chave aleatória | 7D9F2A1C-3B4E-4F5A-8C6D-0E1F2A3B4C5D | 7d9f2a1c-3b4e-4f5a-8c6d-0e1f2a3b4c5d |
      | e-mail          | Fernando@Exemplo.com                 | fernando@exemplo.com                 |
      | celular         | (83) 99999-8888                      | +5583999998888                       |
      | celular com +55 | +55 83 99999-8888                    | +5583999998888                       |

  Esquema do Cenário: CPF passa depois do aviso
    O CPF é um dado que a pessoa nem sempre quer mostrar: o aviso diz que todo mundo com o link vai ver.
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "<chave>"
    Então o cartão pergunta "Usar o CPF?" com o botão "pode mostrar"
    Quando eu confirmo
    Então aparece o aviso "Pix salvo. Agora é só esperar cair."
    E o banco guarda a chave do Fernando "12345678909"

    Exemplos:
      | chave          |
      | 123.456.789-09 |
      | 12345678909    |

  Cenário: CPF sem confirmar o aviso não salva
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "123.456.789-09"
    E eu volto
    Então o banco não tem chave do Fernando

  Cenário: outro aparelho não troca a chave
    Dado que o Fernando já cadastrou a chave pix "7d9f2a1c-3b4e-4f5a-8c6d-0e1f2a3b4c5d" em outro aparelho
    Quando eu abro o evento como Fernando
    Então não aparece o botão de cadastrar pix
    E o cartão de quem é você mostra a chave, cadastrada em outro aparelho
    Quando eu tento gravar a chave do Fernando "hacker@mal.com" direto no banco
    Então o banco recusa
    Quando eu tento gravar a chave do Fernando "" direto no banco
    Então o banco recusa
    E o banco guarda a chave do Fernando "7d9f2a1c-3b4e-4f5a-8c6d-0e1f2a3b4c5d"

  Cenário: o quem é você aberto antes da chave chegar mostra ela quando chega
    Com a rede lenta, o cartão abria sem a parte do pix e só mostrava fechando e abrindo de novo.
    Dado que o Fernando já cadastrou a chave pix "fernando@exemplo.com" em outro aparelho
    E que o banco demora pra mandar as chaves pix
    Quando eu abro o evento como Fernando
    E eu toco em quem é você
    Então o cartão aberto mostra a minha chave, cadastrada em outro aparelho

  Cenário: o quem é você que já fechou não volta quando as chaves pix chegam
    Com a rede lenta, o cartão voltava sozinho por cima da nota, e o toque seguinte batia nele.
    Dado que as chaves pix ainda não chegaram
    Quando eu abro o evento como Fernando
    E eu toco no meu nome
    E eu toco fora do cartão
    E as chaves pix chegam
    Então aparece o botão de cadastrar pix
    E nenhum cartão abre

  Cenário: o quem é você aberto enquanto a chave salva passa a mostrar ela
    Com a rede lenta, o cartão aberto antes da chave subir ainda oferecia cadastrar, e o trocar nunca aparecia.
    Dado que o banco demora pra gravar a chave pix
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "fernando@exemplo.com"
    E eu toco no meu nome
    E a chave pix termina de salvar
    Então o cartão aberto mostra a minha chave, com trocar e apagar

  Cenário: sem chave, o cartão de quem é você cadastra
    Quando eu abro o evento como Lia
    E eu cadastro a chave pix "lia@exemplo.com" pelo cartão de quem é você
    Então aparece o aviso "Pix salvo. Agora é só esperar cair."
    E o banco guarda a chave da Lia "lia@exemplo.com"

  Cenário: trocar a chave no aparelho que cadastrou
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "fernando@exemplo.com"
    E eu toco no meu nome
    E eu toco em trocar a chave pix
    E eu troco a chave por "fernando@novo.com"
    Então aparece o aviso "Pix salvo. Agora é só esperar cair."
    E o banco guarda a chave do Fernando "fernando@novo.com"

  # apagar grava a chave vazia: sem chave, qualquer aparelho cadastra de novo, como no começo
  Cenário: apagar a chave, e outro aparelho cadastrar de novo
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "fernando@exemplo.com"
    E eu toco no meu nome
    E eu apago a chave pix
    Então aparece o aviso "Chave apagada."
    E o banco guarda a chave do Fernando ""
    Quando eu abro o evento como Fernando em outro aparelho
    E eu cadastro a chave pix "fernando@outro.com"
    Então o banco guarda a chave do Fernando "fernando@outro.com"

  Cenário: aparelho sem espaço não cadastra a chave
    Sem o segredo guardado, ninguém mais trocaria nem apagaria a chave: melhor não cadastrar e avisar.
    Quando eu abro o evento como Fernando
    E este aparelho fica sem espaço
    E eu cadastro a chave pix "fernando@exemplo.com"
    Então aparece o aviso "O celular tá sem espaço: a chave não salvou"
    E o banco não tem chave do Fernando

  Regra: a chave do dono do aparelho entra num toque, e depois sozinha
    Quem tem a receber não passa pelo cartão pra repetir a chave de sempre: o botão mostra ela e salva no toque.
    O cartão fica pra quem quer outra. A chave é do dono do aparelho, o nome que ele mais usa: pros outros nomes
    não aparece. De três eventos com o mesmo nome pra cima, nem precisa tocar.

    Exemplo: um toque usa a minha chave de sempre
      Dado que eu já usei a chave pix "fernando@exemplo.com" em outro evento
      Quando eu abro o evento como Fernando
      Então o botão do pix mostra a chave "fernando@exemplo.com"
      Quando eu toco em usar minha chave pix
      Então aparece o aviso "Pix salvo. Agora é só esperar cair."
      E o banco guarda a chave do Fernando "fernando@exemplo.com"
      E não aparece o botão de cadastrar pix

    Exemplo: sendo outra pessoa, o aparelho não oferece a chave do dono
      Dado que eu já usei a chave pix "fernando@exemplo.com" como Fernando
      E que este aparelho foi Fernando em 2 eventos
      Quando eu abro o evento como Lia
      Então o cartão de quem é você só oferece cadastrar uma chave

    Exemplo: no terceiro evento como Fernando, a chave entra sozinha
      Dado que eu já usei a chave pix "fernando@exemplo.com" como Fernando
      E que este aparelho foi Fernando em 2 eventos
      Quando eu abro o evento como Fernando
      Então o banco guarda a chave do Fernando "fernando@exemplo.com"
      E não aparece o botão de cadastrar pix

    Exemplo: o CPF não vai sozinho pro evento seguinte
      Cada evento é outra turma: o aviso de que todo mundo vê o CPF vale pra um só.
      Dado que eu já usei a chave pix "12345678909" como Fernando
      E que este aparelho foi Fernando em 2 eventos
      Quando eu abro o evento como Fernando
      Então aparece o botão de cadastrar pix
      E o banco não tem chave do Fernando

    Exemplo: outra chave, pelo cartão de quem é você
      Dado que eu já usei a chave pix "fernando@exemplo.com" em outro evento
      Quando eu abro o evento como Fernando
      E eu cadastro a chave pix "fernando@novo.com" pelo cartão de quem é você
      Então o banco guarda a chave do Fernando "fernando@novo.com"
