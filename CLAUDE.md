# PITOQUINHA — memória do projeto (leia antes de qualquer coisa)

Este arquivo é a **memória entre conversas**. Todo chat novo deve lê-lo primeiro e mantê-lo
atualizado no fim de cada entrega ("Histórico recente" e "Pendências").

## O que é
- Segunda IA do usuário (a primeira é o **JARVIS**, repositório `joao-pedro-garcia/jarvis-ia`).
- **IA de estudos** para uma estudante passar no **ENEM/vestibular de universidade pública**,
  foco em **Medicina** — prova principal **UFT** (Tocantins), também UFNT (Araguaína), UFPI, UFMA e outras; outros cursos podem ser escolhidos em Configurações.
- Mesma tecnologia do JARVIS (Whisper, fotos/vídeos, Groq + Gemini grátis, Termux), mas outra
  personalidade (tutora carinhosa e exigente) e interface clara/acolhedora (NÃO o visual HUD do JARVIS).

## Regras do usuário (valem sempre)
- **NÃO mexer no JARVIS.** Nada de alterar o repositório dele. A Pitoquinha só LÊ as chaves do JARVIS
  (`server/core/jarvis-keys.js`) quando a estudante toca em "Usar as chaves do JARVIS".
- **Tudo gratuito**: Groq e Gemini (planos grátis), sem cartão. Nada pago obrigatório.
- Fotos e microfone são prioridade (escutar tão bem quanto o JARVIS). Fluxo pensado para o celular.
- O que o JARVIS tem e não é de estudo (Bíblia, notícias, clima, casa, motores, palmas, modo dormir) não entra.
- Não inventar dados (notas de corte, datas, pesos de edital). Não fingir que algo funciona.
- O usuário fala português do Brasil, usa Android (Poco M7 Pro), não é programador: passo a passo curto.
- Nunca repetir chaves que ele colar no chat; orientar a colar no app.

## Como rodar e testar
- `npm start` → http://localhost:3001 (porta 3001; o JARVIS usa a 3000).
- Celular: `sh scripts/celular.sh`, depois o atalho `pitoquinha` (faz git pull e liga; o pkill só casa com
  o caminho da Pitoquinha, nunca com o JARVIS).
- `npm test` → **142 testes** (node:test; inclui `tests/student-sim.test.js`: ~230 frases de estudante — gíria, abreviação, fala transcrita — com o que a Pitoquinha deve entender). `npm run e2e` → **30 etapas** no Chromium com tela de celular e IA
  simulada (`tests/e2e/mock-ai.js`; `GROQ_BASE`/`GEMINI_BASE` apontam para ela). Capturas em `tests/e2e/screenshots/`.
- Este ambiente de desenvolvimento não tem internet: Groq/Gemini só foram testados com simulação. O teste real é no celular.
- Branch de trabalho: `claude/opa-i42idp`. Commits em português.

## Contas (desde a v1.1)
- `server/core/users.js`: contas com nome + PIN (scrypt), cookie HttpOnly de 1 ano, 5 erros → espera 5 min, login
  digitando o nome (a lista de nomes nunca é exposta). A 1ª conta é **admin** e herda os dados antigos de `data/`
  (originais em `data/backups/antes-das-contas/`).
- `server/core/context.js` (AsyncLocalStorage) + `store.js`: arquivos de pessoa (`USER_FILES`) vão para
  `data/users/<id>/`; chaves (`ai-online.json`) e `users.json` ficam em `data/`. Sem nenhuma conta, tudo funciona
  como antes (testes antigos dependem disso).
- Só admin: `/api/ai/*`, `/api/admin/*`, `/api/backups*`, `/api/logs`. Lembretes e eventos (SSE) vão só para o dono.
- Estudante não vê a etapa das chaves no primeiro acesso nem a seção Inteligência/Pessoas/Backup.
- `scripts/online.sh`: link público grátis (Cloudflare Quick Tunnel) — NÃO testado aqui (sem internet).

## Arquitetura (Node puro, ESM, sem build, sem dependências)
- `server/index.js` — HTTP, rotas `/api/*`, SSE, CSP (câmera e microfone liberados para a própria página).
- `server/study/` — `catalog.js` (áreas, matérias, assuntos por incidência, trilhas com ênfase, universidades),
  `methods.js` (10 métodos + questionário de estilo), `learner.js` (motor adaptativo: ranking dos métodos com
  descoberta + UCB, domínio por assunto, sequência de dias), `flashcards.js` (SM-2 + geração pela IA),
  `quiz.js` (questões pela IA com validação/embaralhamento, banco próprio `bank.js` de reserva, caderno de erros),
  `planner.js` (semana), `essay.js` (redação, 5 competências, foto), `profile.js`, `ai.js` (JSON da IA), `routes.js`.
- `server/brain/` — `brain.js` (foto → visão; pedidos diretos: lembrete, flashcards, questões, plano; senão tutora),
  `personality.js` (prompt da tutora com perfil, método da sessão e pontos fracos), `vision.js` (Gemini primeiro —
  lê melhor letra de mão — e Groq), `llm.js` (Groq → Gemini → Ollama), `ai/groq.js` (chat, Whisper, visão,
  modelo "forte" gpt-oss-120b para exatas/redação), `ai/gemini.js`, `ai/local.js`, `auto-memory.js`.
- `server/core/` e `server/modules/{memory,tasks,voice}` — herdados do JARVIS (store, secrets AES-GCM, chats, backup, lembretes, TTS).
- `public/` — PWA. `js/app.js` (navegação, conversa, microfone, câmera/galeria, voz), `js/ui/` (home, quiz, cards,
  study-views = mais/plano/métodos/progresso, essay, settings, onboarding, session). `js/modules/` (hearing, voice,
  attach, device, sounds) são os do JARVIS. Suba `VERSION` em `public/sw.js` quando mudar arquivos do navegador.
- Logo: `public/icons/icon.svg` (passarinho com capelo sobre livro aberto com batimento cardíaco). PNGs: `npm run icons`.

## Estado (28/11/2026)
- Versão 1.0.0 criada a partir da tecnologia do JARVIS (cópia do código; o repositório do JARVIS não foi tocado).
- Primeiro acesso: nome → objetivo (curso, universidades, data da prova, horas, dias, língua, nível) →
  questionário de estilo → chaves grátis (ou do JARVIS) → plano montado.

## Histórico recente (mais novo primeiro)
- v1.3 ("treinar"): NÃO dá para treinar o Groq/Gemini; melhorado tudo em volta: `brain/router.js` (entende pedidos:
  lembrete, flashcards, questões com nº/matéria/dificuldade, simulado, plano, progresso, melhor método, redação;
  expande abreviações hj/vc/oq/q q/qst), vocabulário de matérias muito maior em `catalog.js` (pontua pelo tamanho do
  termo; matéria dita pelo nome vence), `study/pedagogy.js` (protocolo de explicação, como o ENEM cobra cada matéria,
  ajuste por nível, resposta curta quando veio do microfone), conferência das questões da IA por uma 2ª resolução sem
  gabarito (`quiz.verifyQuestions`, pede questões extras para compensar; selo "✓ conferida"), banco próprio com 100
  questões (`bank.js` + `bank2.js`), prova com a IA real `npm run avaliar` (roda no celular, gera relatorio-avaliacao.md).
  Pitoquinha está no ar em https://pitoquinha.onrender.com (Render grátis, dados no repo privado pitoquinha-dados).
- v1.2: simulado ENEM (`study/exam.js`: área 45/dia1/dia2/mini, lotes de 5, nota ESTIMADA com aviso da TRI),
  provas oficiais (`study/official.js`: folha de respostas + gabarito digitado/foto; não guarda gabaritos),
  metas e 18 medalhas (`study/goals.js`), relatório da semana (`study/weekly.js`, IA só escreve a partir dos
  números, com proteção contra resposta estranha), lembrete diário + Web Push sem bibliotecas
  (`core/webpush.js` RFC 8291/8292, `study/notifier.js`), painel do admin com consentimento (`profile.shareProgress`),
  hospedagem: `Dockerfile`, `render.yaml`, `docs/HOSPEDAGEM.md`, cópia dos dados num repositório privado do GitHub
  (`core/cloud-sync.js`, `npm run nuvem:enviar`). NÃO testados de verdade aqui (sem internet): Render, GitHub
  real, entrega real de push pelo Chrome/FCM, URL do INEP.
- v1.1.2: perguntas do primeiro acesso aparecem UMA vez de novo para quem respondeu antes (`ONBOARD_VERSION = 2` em
  `profile.js`, respostas já preenchidas) — pedido do usuário; botão "Refazer as perguntas do começo" em Configurações.
- v1.1: contas por pessoa (primeiro acesso uma vez só, tudo salvo por pessoa), admin com as chaves, prova principal
  (`profile.mainTarget`, padrão **UFT**; o usuário corrigiu: "UFPO" era UFTO = UFT) + lista de federais/estaduais, link para outras pessoas (`scripts/online.sh`).
- v1.0: criação da Pitoquinha.

## Pendências / próximos passos possíveis
- Usuário é de Araguaína-TO: Medicina de Araguaína é da UFNT (marcada junto); UFT tem Medicina em Palmas. Fuso America/Araguaina.
- Testar no celular real: Whisper, foto de questão pelo Gemini, correção de redação por foto, geração de questões.
- Confirmar o nome da IA/estudante com o usuário (o app deixa trocar: Configurações → Perfil → Nome da IA).
- Ideias: ativação por palmas/nome (o JARVIS tem; aqui ficou de fora de propósito), simulado completo por área com
  TRI estimada, estatísticas por competência da redação ao longo do tempo.
