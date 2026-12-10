#!/bin/bash
# $1 entrada, $2 saída, $3 fuzz: pinta de branco o fundo marrom ligado às bordas
f=$1; W=$(identify -format %w $f); H=$(identify -format %h $f); d=""
for x in $(seq 2 15 $((W-3))); do for y in 2 $((H-3)); do d="$d color $x,$y floodfill"; done; done
for y in $(seq 2 15 $((H-3))); do for x in 2 $((W-3)); do d="$d color $x,$y floodfill"; done; done
convert $f -fuzz ${3:-14}% -fill white -draw "$d" $2
