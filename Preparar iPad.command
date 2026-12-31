#!/bin/zsh
# Empaqueta els mapes i dona a l'iPad una adreça privada i xifrada per descarregar-se el simulador.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Cal instal·lar Node 20 o superior: https://nodejs.org"; exit 1; }
TS=/Applications/Tailscale.app/Contents/MacOS/Tailscale
[ -x "$TS" ] || TS=$(command -v tailscale)
[ -n "$TS" ] || { echo "Cal instal·lar Tailscale al Mac i iniciar-hi sessió: https://tailscale.com/download"; exit 1; }
"$TS" status >/dev/null 2>&1 || { echo "Obre Tailscale, inicia-hi sessió i torna a fer doble clic aquí."; exit 1; }
node tools/build-pack.mjs || exit 1
echo; echo "Si surt un enllaç, obre'l i accepta activar HTTPS i Serve (només cal el primer cop)."
"$TS" serve --bg 5151 || exit 1
echo; echo "Obre aquesta adreça https al Safari de l'iPad (amb Tailscale connectat):"; "$TS" serve status
echo; echo "Per deixar de compartir-lo: $TS serve --https=443 off"; echo
curl -s -o /dev/null --max-time 2 http://127.0.0.1:5151/app.json && { echo "El simulador ja està engegat al Mac."; exit 0; }
exec node server.mjs
