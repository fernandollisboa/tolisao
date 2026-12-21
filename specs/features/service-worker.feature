# language: pt
Funcionalidade: O service worker guarda cópia sem estragar a resposta
  A página vem da rede primeiro, com prazo e cache de reserva; o arquivo de uma versão já guardada
  sai do cache. A cópia pro cache tem que sair antes de o navegador começar a ler a resposta,
  senão "Response body is already used".

  Cenário: página e arquivo guardam cópia antes da leitura
    Quando o service worker busca um arquivo e o cache demora pra abrir
    Então ele copia a resposta antes de o navegador ler
    E guarda a cópia no cache
    Quando o service worker busca a página e o cache demora pra abrir
    Então ele copia a resposta antes de o navegador ler
    E guarda a cópia no cache

  Cenário: resposta com erro não vai pro cache
    Quando o service worker busca um arquivo que responde com erro
    Então ele não copia nem guarda nada

  Cenário: versão nova do arquivo substitui a velha no cache
    Cada deploy muda a versão do app.js e do style.css: guardar todas enchia o celular
    de quem usa muito, uma cópia por deploy, pra sempre.
    Quando o service worker guarda a versão nova de um arquivo que já tinha cópia
    Então o cache só tem a versão nova desse arquivo
    E os outros arquivos continuam no cache
    E sem rede, o arquivo abre com a versão nova

  Cenário: arquivo de uma versão já guardada abre da cópia, sem perguntar pra rede
    Cada versão do app.js e do style.css nunca muda depois do deploy. Num 3G engasgado, esperar a rede
    em cada arquivo, um depois do outro, fazia o app instalado levar 12 s pra abrir.
    Dado que o service worker já tem cópia de um arquivo
    Quando ele busca esse arquivo e a rede demora a responder
    Então o arquivo abre com a cópia guardada
    E a rede nem é chamada

  Cenário: com sinal ruim, a imagem guardada abre na hora e a rede atualiza a cópia
    Dado que o service worker já tem cópia de uma imagem
    Quando ele busca essa imagem e a rede demora a responder
    Então a imagem abre com a cópia guardada
    Quando a rede enfim responde
    Então o cache fica com a versão da rede

  Cenário: com sinal ruim, a página guardada abre sem esperar 2 segundos pela rede
    A página é o que traz a versão nova, então ainda pergunta pra rede, mas por pouco tempo:
    quem já abriu o app antes não fica olhando tela branca.
    Dado que o service worker já tem cópia da página
    Quando ele busca a página e a rede leva 2 segundos pra responder
    Então a página abre com a cópia guardada

  Cenário: sem cópia guardada, a rede lenta ainda abre o arquivo
    Quando o service worker busca um arquivo sem cópia e a rede demora a responder
    Então o arquivo abre com o que veio da rede

  Cenário: com sinal ruim, a cópia de outra versão não serve
    A página nova pede o app.js da versão dela: o de outro deploy com o style.css deste quebra a tela.
    Dado que o service worker só tem cópia de outra versão de um arquivo
    Quando ele busca esse arquivo e a rede demora a responder
    Então o arquivo abre com o que veio da rede
