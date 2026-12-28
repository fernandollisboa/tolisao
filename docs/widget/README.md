# as folhas do widget do Android

As opções desenhadas antes de escolher o visual do `widget/`. Nomes e valores inventados.

- **Escolhidos:** o 2 (2x1), o 3 (2x2) e o **5b** (3x2, com o valor grande). O 5c chegou a ser
  feito e saiu: o código da bolinha está no commit c0b35a4.
- **Referência guardada: o 5a**, o 3x2 com pontilhado, como linha de nota fiscal. É a mesma linha do 3, só mais larga:
  pra trocar, no `Linhas.java` o `MAIOR` passa a usar a `linha_nota` em vez da `linha_pessoa`.
- **O botão do Claude: a diva + lápis** (o 2 do `botao-*.png`). As outras cinco ficam guardadas, principalmente
  a diva na fichinha (3 e 4), que é a ficha do site.
- **O botão de atualizar:** em escolha (`atualizar-*.png`, e as setas em pixel no `seta-*.png`); a de hoje tá na frente.

| arquivo | o que mostra | como refaz |
| --- | --- | --- |
| `ideias.png` | as seis ideias (1 a 6) | `node docs/widget/ideias.cjs` |
| `valor-claro.png`, `valor-escuro.png` | o 2 e o 3 acertados e os cinco jeitos do valor no 5 (5a a 5e) | `node docs/widget/valor.cjs` |
| `botao-claro.png`, `botao-escuro.png` | os seis botões do Claude, no 2x1 e no 3x2 | `node docs/widget/botao.cjs` |
| `atualizar-claro.png`, `atualizar-escuro.png` | os jeitos do botão de atualizar no 3x2 | `node docs/widget/atualizar.cjs` |
| `seta-claro.png`, `seta-escuro.png` | a seta de hoje e sete em pixel | `node docs/widget/seta.cjs` |
| `ficou.png` | os três como saíram no Android, claro e escuro | as fotos do teste (`widget/README.md`) |
