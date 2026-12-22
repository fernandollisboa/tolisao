# specs/ · o que vira cenário

cenário é caro (um navegador cada, ~1 s) e é a spec que o dono lê. só entra o que quem usa o tô lisa sente.
vale pro `servidor/specs/` também: lá quem sente é quem recebe o aviso e o dono no painel.

## antes de escrever, responda em ordem

1. **a pessoa vê, toca ou recebe isso?** (tela, zap, pix copiado, aviso no celular, outro aparelho vendo) não → não é cenário.
2. **dá pra escrever sem banco, localStorage, tok, KV, cache, cron, json, código HTTP, nome de campo, seletor ou px?** não dá → é teste de dentro. reescreva pelo que aparece na tela (ou no outro aparelho), ou mude de camada.
3. **é conta, formato ou decisão com entrada e saída?** (saldo, acerto, centavo, `clean()`, merge, pix/BR Code, CRC, data, mêsversário, máscara de valor, frase da cobrança) → **unidade**: `node --test`, sem dependência, tabela de casos (`specs/unidade/`, ou `servidor/test/`). no máximo um cenário mostra a regra na tela.
4. **é regra de arquivo?** (regra do banco, CSP, flag em teste, tamanho de imagem, `role="button"` no teclado) → **`_regras.cjs`**, sim ou não.
5. **é limpeza, cota, protocolo, migração ou config?** (KV, TTL, 50 fetch, CORS, 4xx, VAPID, secrets, gaveta velha) → unidade. migração sai junto com o código dela.
6. **já tem cenário com o mesmo `Então` por outra porta?** (outro botão, outra tela) → não escreva: um caminho por regra.

dúvida → unidade. subir pra cenário depois é fácil; tirar é o que a gente teve que fazer (#432).

## é cenário (daqui)

- `acerto.feature` "quitar pelo ✔": quito e o Falta pagar muda.
- `anotar.feature` "o mesmo gasto anotado duas vezes pede confirmação".
- `evento.feature` "nome digitado que já é de outra turma pergunta": ninguém cai no churras de estranho.
- servidor `aviso.feature` "o perdão avisa quem devia, não quem perdoou".

## não é cenário (daqui)

- servidor: "o evento apagado leva junto as inscrições e o tok" (9f63e34). ninguém sente, é limpeza do KV: virou tabela no `servidor/test/cobranca.test.mjs`, com apagado / de hoje / fora do ar.
- `pix.feature` "tento gravar … direto no banco / o banco recusa": regra do banco → `npm run regras` (já confere).
- o `service-worker.feature` rodava o `sw.js` num `vm`, sem navegador: virou `specs/unidade/sw.test.mjs`.
- "pelo teclado" e "o leitor de tela lê o ✕": é `tabindex`, keydown e `aria-label` no arquivo → `_regras.cjs`.
- `tema.feature` "no natal, a diva deseja boas festas no dia": data → frase → virou `specs/unidade/tema.test.mjs`.

## sempre

- `Então` não lê o banco nem o localStorage: diz o que a pessoa vê, ou o que outro aparelho vê.
- bug corrigido ganha teste na camada mais baixa que pegaria ele, não necessariamente cenário.
- o `npm run regras` barra palavra de implementação no título e nos passos dos `.feature` (site e servidor), sem lista de exceção. não contorne trocando a palavra: se precisou dela, o teste é de unidade.
- ele também barra passo do site que nenhum cenário usa (`bddgen export --unused-steps`): apagou cenário, apague o passo que sobrou.
- o hook do `.claude/settings.json` roda o `_regras.cjs` a cada edição num `.feature` ou em `specs/passos/`.
