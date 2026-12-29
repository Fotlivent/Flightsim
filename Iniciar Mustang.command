#!/bin/zsh
# Doble clic al Finder per engegar el simulador.
cd "$(dirname "$0")"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null; then echo "Cal Node.js 20 o superior: https://nodejs.org"; read -k1; exit 1; fi
[ -d node_modules/three ] || npm install
[ -d data/img/13 ] || node tools/fetch-data.mjs
npm start
