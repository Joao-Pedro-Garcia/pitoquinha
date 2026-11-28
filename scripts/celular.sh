#!/usr/bin/env sh
# PITOQUINHA no celular (Termux) — UM comando liga tudo:
#   1) impede o Android de fechar o Termux (termux-wake-lock)
#   2) baixa as atualizações da Pitoquinha (nunca mexe nos seus dados em data/)
#   3) liga a IA do celular (Ollama), se estiver instalada — reserva sem internet
#   4) inicia a Pitoquinha na porta 3001
# Na primeira vez cria o atalho "pitoquinha": depois é só digitar  pitoquinha
# O JARVIS usa a porta 3000: os dois podem ficar ligados ao mesmo tempo, e este
# script NUNCA desliga nem altera o JARVIS.
#
# Tudo fica dentro de main(): o shell lê a função inteira antes de executar, então
# o "git pull" pode atualizar este próprio arquivo sem atrapalhar a execução.

main() {
  MODEL="${AI_MODEL:-qwen2.5:0.5b}"
  PORT="${PORT:-3001}"
  ROOT="$(cd "$(dirname "$0")/.." && pwd)" || exit 1
  cd "$ROOT" || exit 1
  msg() { printf '\n  %s\n' "$*"; }
  ollama_up() { curl -s -m 2 http://127.0.0.1:11434/api/tags >/dev/null 2>&1; }

  # Atalho "pitoquinha" (Termux: $PREFIX/bin já está no PATH)
  if [ -n "${PREFIX:-}" ] && [ -d "$PREFIX/bin" ] && [ ! -e "$PREFIX/bin/pitoquinha" ]; then
    printf '#!%s/bin/sh\nexec sh "%s/scripts/celular.sh" "$@"\n' "$PREFIX" "$ROOT" > "$PREFIX/bin/pitoquinha" && chmod +x "$PREFIX/bin/pitoquinha" \
      && msg "Atalho criado. Da próxima vez, digite só:  pitoquinha"
  fi

  # 1) Não deixar o Android fechar o Termux
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock

  # 2) Atualizações (se não houver internet, segue com a versão atual)
  if [ "${PITOQUINHA_NO_UPDATE:-0}" != "1" ] && command -v git >/dev/null 2>&1; then
    if git pull --ff-only -q >/dev/null 2>&1; then msg "Pitoquinha atualizada."; else msg "Sem atualização agora (sem internet?) — seguindo com a versão atual."; fi
  fi
  [ -d node_modules ] || npm install --no-audit --no-fund --silent

  # 3) IA do celular (opcional): só se o Ollama estiver instalado — o JARVIS pode já tê-lo ligado
  if command -v ollama >/dev/null 2>&1; then
    if ! ollama_up; then
      msg "Ligando a IA do celular (Ollama)…"
      nohup ollama serve > "$HOME/ollama.log" 2>&1 &
      i=0
      while [ "$i" -lt 30 ] && ! ollama_up; do sleep 1; i=$((i + 1)); done
    fi
    if ollama_up && ! ollama list 2>/dev/null | awk 'NR>1 {print $1}' | grep -qx "$MODEL"; then
      msg "Baixando o modelo $MODEL (só na primeira vez)…"
      ollama pull "$MODEL" || msg "Não consegui baixar o modelo agora. A Pitoquinha usa o Groq/Gemini."
    fi
  fi

  # 4) Uma Pitoquinha antiga ainda ligada (outra sessão do Termux) prenderia a porta.
  #    O padrão abaixo só casa com a Pitoquinha — o JARVIS ("node server/index.js") não é tocado.
  if pkill -f "$ROOT/server/index.js" 2>/dev/null; then msg "Desliguei a Pitoquinha antiga que estava aberta."; sleep 1; fi

  msg "Abra no Chrome:  http://localhost:$PORT     (para desligar: CTRL + C)"
  PORT="$PORT" AI_MODEL="$MODEL" exec node "$ROOT/server/index.js"
}

main "$@"
exit
