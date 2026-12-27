# widget do Android

Três widgets pra tela inicial com quem me deve, em todos os eventos: o pequeno (2x1), o em pé (2x2) e o maior (3x2, com a
bolinha de cada um). A lista rola; o balão abre o Claude, o ↻ lê na hora e o resto abre o site. Java puro, sem dependência
no app; o Robolectric entra só nos testes. Não vai pro site. As opções de visual estão em `docs/widget/`.

- O que muda de um pro outro está no `Tamanho.java`; as linhas, no `Linhas.java`.
- O texto é imagem (`Letra.java`): o Android não deixa widget usar fonte própria. A `vt323.ttf` é a `fonts/vt323.woff2`
  convertida (OFL 1.1). As cores das bolinhas são a `PALETTE` do `app.js`: mudou lá, mude no `Conta.java`.
- O balão abre `claude.ai/new` no app do Claude, com um começo de frase. O código pessoal não vai junto.
- Lê o `GET /meus-eventos` da API com o código pessoal, de 30 em 30 minutos e só com rede (o Android pode atrasar).
  Só lê. Se falhar, fica o último valor com a hora dele.
- O código é colado na tela que abre ao pôr o primeiro widget; os outros usam o mesmo. Fica só no aparelho, fora do backup, e some quando o último widget
  sai. **Nunca escreva um código aqui no repo.**
- Trocou o formato do `/meus-eventos` (`servidor/src/leitura.js`)? Mude o `Conta.java`.

## comandos

Precisa do JDK 17+, do Gradle 8.14 e do Android SDK (`ANDROID_HOME`, plataforma 35).

- testes: `gradle testDebugUnitTest` (com `-Dfotos=/pasta`, salva as imagens do widget no claro e no escuro)
- APK: `gradle assembleRelease -Pchave=/caminho.jks -Psenha=…` (alias `tolisa`). O Android só atualiza por cima um APK
  assinado com a mesma chave; ela fica fora do repo.
