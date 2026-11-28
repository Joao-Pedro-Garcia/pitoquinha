#!/usr/bin/env sh
# PITOQUINHA PARA OUTRAS PESSOAS — cria um link https grátis (Cloudflare Quick Tunnel, sem conta e
# sem cartão) para quem não está no seu celular abrir a Pitoquinha pelo próprio celular.
# Uso (numa sessão NOVA do Termux, com a Pitoquinha já ligada na outra):  sh ~/pitoquinha/scripts/online.sh
# Observações:
#   • o link muda toda vez que você liga isto; mande o link novo para as pessoas;
#   • funciona enquanto o seu celular estiver ligado, com internet e com o Termux aberto;
#   • cada pessoa entra com a conta dela (nome + senha). Só você (administrador) vê as chaves.
PORT="${PORT:-3001}"
msg() { printf '\n  %s\n' "$*"; }

if ! command -v cloudflared >/dev/null 2>&1; then
  msg "Instalando o cloudflared (só na primeira vez)…"
  pkg install -y cloudflared >/dev/null 2>&1 || { msg "Não consegui instalar o cloudflared (sem internet?). Tente: pkg install cloudflared"; exit 1; }
fi
if ! curl -s -m 3 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
  msg "A Pitoquinha não está ligada. Ligue primeiro em outra sessão com:  pitoquinha"
  exit 1
fi
# Segurança: a primeira conta criada vira administrador. Crie a SUA antes de abrir para os outros.
if curl -s -m 3 "http://127.0.0.1:$PORT/api/auth" | grep -q '"hasUsers":false'; then
  msg "Antes, crie a SUA conta (administrador) no Chrome: http://localhost:$PORT — depois rode isto de novo."
  exit 1
fi
command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock
LOG="$HOME/pitoquinha-online.log"
msg "Criando o link… (para desligar: CTRL + C)"
cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT" > "$LOG" 2>&1 &
PID=$!
i=0; URL=""
while [ "$i" -lt 40 ] && [ -z "$URL" ]; do sleep 1; URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -n 1); i=$((i + 1)); done
if [ -z "$URL" ]; then msg "Não consegui criar o link agora. Veja $LOG"; kill "$PID" 2>/dev/null; exit 1; fi
msg "Pronto! Mande este link para as pessoas:"
msg "   $URL"
msg "Cada uma cria a conta dela na primeira vez. Deixe esta sessão aberta."
wait "$PID"
