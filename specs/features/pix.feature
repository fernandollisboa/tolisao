# language: pt
Funcionalidade: Cadastrar a chave pix
  Chave aleatória, e-mail, celular ou CPF; o CPF só depois de um aviso, que todo mundo com o link vê a chave.
  Só o aparelho que cadastrou consegue trocar ou apagar a chave depois, no cartão de quem é você.

  Contexto:
    Dado o evento "bailedamada" com Fernando, Júlia, Lia, Mengla e Klinsmann
    E os gastos:
      | o quê        | valor  | pagou    | divide entre                            |
      | Airbnb       | 510,00 | Fernando | Mengla, Lia, Fernando, Júlia, Klinsmann |
      | Gasolina ida | 136,00 | Júlia    | Mengla, Lia, Fernando, Júlia            |

  # o que passa e o que não passa (fixo, e-mail sem o ponto, CPF que não fecha) está no specs/unidade/pix.test.mjs
  Cenário: chave torta fica vermelha até corrigir
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "(83) 3222-1234"
    Então o cartão barra a chave em vermelho
    Quando eu volto a digitar
    Então o vermelho sai
    Quando eu troco a chave por "fernando@exemplo.com"
    Então o cartão fecha

  # o CPF com ponto e traço vira só número: specs/unidade/pix.test.mjs
  Cenário: CPF passa depois do aviso
    O CPF é um dado que a pessoa nem sempre quer mostrar: o aviso diz que todo mundo com o link vai ver.
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "123.456.789-09"
    Então o cartão pergunta "Usar o CPF?" com o botão "pode mostrar"
    Quando eu confirmo
    Então aparece o aviso "Pix salvo. Agora é só esperar cair."
    E o cartão de quem é você mostra a minha chave "12345678909"

  Cenário: CPF sem confirmar o aviso não salva
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "123.456.789-09"
    E eu volto
    Então aparece o botão de cadastrar pix

  # o banco recusar a troca e o apagar sem o segredo do aparelho: npm run regras e specs/unidade/banco.test.mjs
  Cenário: a chave cadastrada em outro aparelho só se vê, não se troca
    Dado que o Fernando já cadastrou a chave pix "7d9f2a1c-3b4e-4f5a-8c6d-0e1f2a3b4c5d" em outro aparelho
    Quando eu abro o evento como Fernando
    Então não aparece o botão de cadastrar pix
    E o cartão de quem é você mostra a chave, cadastrada em outro aparelho

  Cenário: o quem é você aberto antes da chave chegar mostra ela quando chega
    Com a rede lenta, o cartão abria sem a parte do pix e só mostrava fechando e abrindo de novo.
    Dado que o Fernando já cadastrou a chave pix "fernando@exemplo.com" em outro aparelho
    E que a rede tá lenta pra trazer as chaves pix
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
    Dado que a rede tá lenta pra salvar a chave pix
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "fernando@exemplo.com"
    E eu toco no meu nome
    E a chave pix termina de salvar
    Então o cartão aberto mostra a minha chave, com trocar e apagar

  Cenário: sem chave, o cartão de quem é você cadastra
    Quando eu abro o evento como Lia
    E eu cadastro a chave pix "lia@exemplo.com" pelo cartão de quem é você
    Então aparece o aviso "Pix salvo. Agora é só esperar cair."
    E o cartão de quem é você mostra a minha chave "lia@exemplo.com"

  Cenário: trocar a chave no aparelho que cadastrou
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "fernando@exemplo.com"
    E eu toco no meu nome
    E eu toco em trocar a chave pix
    E eu troco a chave por "fernando@novo.com"
    Então aparece o aviso "Pix salvo. Agora é só esperar cair."
    E o cartão de quem é você mostra a minha chave "fernando@novo.com"

  # apagar grava a chave vazia: sem chave, qualquer aparelho cadastra de novo, como no começo
  Cenário: apagar a chave, e outro aparelho cadastrar de novo
    Quando eu abro o evento como Fernando
    E eu cadastro a chave pix "fernando@exemplo.com"
    E eu toco no meu nome
    E eu apago a chave pix
    Então aparece o aviso "Chave apagada."
    E aparece o botão de cadastrar pix
    Quando eu abro o evento como Fernando em outro aparelho
    E eu cadastro a chave pix "fernando@outro.com"
    Então o cartão de quem é você mostra a minha chave "fernando@outro.com"

  Cenário: aparelho sem espaço não cadastra a chave
    Sem o segredo guardado, ninguém mais trocaria nem apagaria a chave: melhor não cadastrar e avisar.
    Quando eu abro o evento como Fernando
    E este aparelho fica sem espaço
    E eu cadastro a chave pix "fernando@exemplo.com"
    Então aparece o aviso "O celular tá sem espaço: a chave não salvou"
    E aparece o botão de cadastrar pix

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
      E não aparece o botão de cadastrar pix
      E o cartão de quem é você mostra a minha chave "fernando@exemplo.com"

    Exemplo: sendo outra pessoa, o aparelho não oferece a chave do dono
      Dado que eu já usei a chave pix "fernando@exemplo.com" como Fernando
      E que este aparelho foi Fernando em 2 eventos
      Quando eu abro o evento como Lia
      Então o cartão de quem é você só oferece cadastrar uma chave

    Exemplo: no terceiro evento como Fernando, a chave entra sozinha
      Dado que eu já usei a chave pix "fernando@exemplo.com" como Fernando
      E que este aparelho foi Fernando em 2 eventos
      Quando eu abro o evento como Fernando
      Então não aparece o botão de cadastrar pix
      E o cartão de quem é você mostra a minha chave "fernando@exemplo.com"

    Exemplo: o CPF não vai sozinho pro evento seguinte
      Cada evento é outra turma: o aviso de que todo mundo vê o CPF vale pra um só.
      Dado que eu já usei a chave pix "12345678909" como Fernando
      E que este aparelho foi Fernando em 2 eventos
      Quando eu abro o evento como Fernando
      Então aparece o botão de cadastrar pix
