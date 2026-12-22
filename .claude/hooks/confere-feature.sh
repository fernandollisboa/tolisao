#!/bin/sh
# depois de cada edição num .feature ou num passo, a IA já fica sabendo se o cenário falou de banco, tok, KV, px…
# ou se sobrou passo sem uso, sem esperar o CI. Menos de 1 s; saída 2 manda o erro de volta pro Claude.
f=$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).tool_input.file_path||"")}catch{}})')
case "$f" in *.feature | */specs/passos/*.cjs) ;; *) exit 0 ;; esac
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -x node_modules/.bin/bddgen ] || exit 0 # sem npm ci, o _regras não roda o bddgen
erro=$(node specs/_regras.cjs 2>&1 >/dev/null) || { echo "$erro" >&2; exit 2; }
