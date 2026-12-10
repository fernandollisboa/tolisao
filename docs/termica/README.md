# impressões do tô lisa na térmica

modelos do tô lisa pra impressora térmica de bobina (44 mm de largura, 203 dpi), feitos no **Estúdio Térmica** (o editor de etiquetas em HTML puro: `estudio-original.html`).

## pra imprimir

abra o `estudio-tolisa.html` no navegador, em **Modelos**, grupo **tô lisa**. os 14 modelos já estão lá dentro:

| modelo | o que é |
| --- | --- |
| nota | quem deve quem, com o QR do evento |
| comanda | os gastos, a tabela quem pagou / parte / saldo e o acerto |
| cobrança Pix (lote) | um papel por devedor, com o QR do pix (lote: `devedor;valor`) |
| recibo de pago (lote) | carimbo PAGO (lote: `de;pra;valor`) |
| plaquinha de mesa | o nome do evento e o QR pra entrar |
| divulgação (cartaz / lambe) | sem evento: a diva, "tô lisa", o QR do site |
| lambe (faixas / crescendo) | faixas pretas e brancas de "TÔ LISA · QUEM ME DEVE?" em volta do QR |
| lambe da prévia 1 a 5 | as colagens de figurinhas da prévia do link, deitadas no papel |

cada modelo também está em `modelos/`: o `.json` entra pelo **Importar** do Estúdio e o `-imprimir.png` é como sai na térmica (1 ponto por pixel, preto e branco).

o evento dos exemplos (churras de sábado: Fernando, Yohan e Charles) existe de verdade: https://tolisa.com.br/?evento=m89819. a chave pix da cobrança é de mentira (`fernando@exemplo.com`): troque no Estúdio antes de imprimir pra valer.

## pra mexer

da raiz do repo (usa o chromium do `specs/_pw.cjs`):

- `node docs/termica/gera.cjs [prefixo|nomes…]`: lê o `layouts.cjs` e escreve em `modelos/` o `.json`, o `.png` em 2x e o `-imprimir.png` de cada um, mais a folha comparativa (`folha*.png`). sem argumento, gera todos.
- `node docs/termica/monta-html.cjs`: refaz o `estudio-tolisa.html` a partir do `estudio-original.html` e dos 14 `.json` da lista `NOMES`.
- `node docs/termica/pdf.cjs <png> <json> <saída.pdf>`: PDF de uma página do tamanho exato da tira.

no `layouts.cjs`, cada modelo é uma lista de `[item, espaço depois]` no formato do Estúdio. os `l3-*`, `l4-*` e `l5-*` e os `lambe-1` a `lambe-5` são as variações que não entraram no HTML.

## os lambes da prévia

as colagens são as prévias do link de antes: `og3.jpg` a `og6.jpg`, que saíram da raiz em 16/out (o original está em `git show 87587e2:og3.jpg`), e a `og/inicio.jpg`. na térmica o fundo marrom do quadro vira um bloco preto, então o `lambes/fundo.sh` pinta de branco o marrom ligado às bordas (`./fundo.sh og4.jpg saida.png 10`). depois a imagem foi aparada, deitada (90°) e salva em cinza em `lambes/`. o `layouts.cjs` ainda puxa o contraste (`brightness(1.2) contrast(1.6)`) pra o texto dos cartões não sumir no pontilhado. o que é amarelo (emoji, marca-texto) sai bem clarinho.
