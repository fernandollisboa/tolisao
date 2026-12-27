# widget do Android

Widget médio (4x2) pra tela inicial: quanto me devem, quanto eu devo e quem me deve, em todos os eventos. Java puro, sem
dependência no app; o Robolectric entra só nos testes. Não vai pro site.

- Lê o `GET /meus-eventos` da API com o código pessoal, de 30 em 30 minutos e só com rede (o Android pode atrasar).
  Só lê. Se falhar, fica o último valor com a hora dele.
- O código é colado na tela que abre ao pôr o widget. Fica só no aparelho, fora do backup, e some quando o último widget
  sai. **Nunca escreva um código aqui no repo.**
- Trocou o formato do `/meus-eventos` (`servidor/src/leitura.js`)? Mude o `Conta.java`.

## comandos

Precisa do JDK 17+, do Gradle 8.14 e do Android SDK (`ANDROID_HOME`, plataforma 35).

- testes: `gradle testDebugUnitTest` (com `-Dfotos=/pasta`, salva as imagens do widget no claro e no escuro)
- APK: `gradle assembleRelease -Pchave=/caminho.jks -Psenha=…` (alias `tolisa`). O Android só atualiza por cima um APK
  assinado com a mesma chave; ela fica fora do repo.
