#!/bin/sh
# Da lanciare prima di ogni pubblicazione: alza il numero di versione, così chi ha l'app vede "Installa aggiornamento".
cd "$(dirname "$0")" || exit 1
n=$(( $(sed -n 's/.*"v":\([0-9]*\).*/\1/p' docs/versione.json) + 1 ))
echo "{\"v\":$n}" > docs/versione.json
sed -i "s/const VERSIONE=[0-9]*/const VERSIONE=$n/" docs/index.html
sed -i "s/jackgoal-[0-9]*'/jackgoal-$n'/" docs/sw.js
echo "versione $n"
