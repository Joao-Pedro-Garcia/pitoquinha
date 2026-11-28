# Pitoquinha 🩺📚

<img src="public/icons/icon.svg" width="96" alt="Logo da Pitoquinha">

A **Pitoquinha** é uma IA de estudos feita para passar no **ENEM** e em vestibulares de
**universidade pública**. O foco principal é **Medicina** — com a **UFT** (Tocantins) como prova principal (dá para trocar), a **UFNT** (Araguaína) e as outras federais (UFPI, UFDPar, UFMA, UFC, UFPE, UFRN, UFPB, UFPA, UFBA, UnB…) e estaduais (UEMA/PAES, UESPI), e dá para
trocar o curso nas configurações (Direito, Engenharia, Odontologia, Enfermagem, Psicologia…).

Ela usa a **mesma tecnologia do JARVIS** (microfone com Whisper, fotos e vídeos, Groq e Gemini
grátis, roda no celular pelo Termux), mas é **outra IA**, com outra personalidade e outra
interface. **O JARVIS continua igual**: são repositórios separados, e a Pitoquinha só *lê* as
chaves do JARVIS se você pedir.

Tudo **gratuito**: sem assinatura e sem cartão.

## Contas: cada pessoa com o seu progresso

- Na primeira vez no aparelho, quem instalou cria a conta do **administrador** (nome + senha de 4 a 8 números).
- Outras pessoas tocam em **“Sou nova(o) aqui — criar conta”**. Cada uma tem os **seus** dados, separados:
  respostas do primeiro acesso, plano, dias de estudo 🔥, flashcards, questões, redações, conversas e lembretes.
- As perguntas do primeiro acesso aparecem **uma vez só** por pessoa. Para mudar depois: ⚙️ Configurações.
- Quem entra uma vez **fica conectado** naquele aparelho.
- Só o **administrador** vê as chaves da IA, a lista de pessoas (nova senha para quem esqueceu, apagar conta)
  e os backups. As outras pessoas usam a IA que o administrador ligou.

## O que ela faz

| | |
|---|---|
| 📷 **Foto da questão** | Tire a foto (câmera direto) ou escolha da galeria: ela identifica a matéria, resolve passo a passo, mostra a pegadinha e oferece questões parecidas. Também corrige anotações, mapas mentais e redação escrita à mão. |
| 🎙️ **Microfone** | A mesma escuta do JARVIS: toque para falar e toque de novo para enviar; o Whisper (Groq) entende até voz baixa. Pode responder falando. |
| 💬 **Tirar dúvidas** | Tutora paciente, ligada ao ENEM. Explica de outro jeito, cria flashcards e questões do que acabou de explicar. Também conversa sobre outros assuntos, como agente pessoal. |
| 🔬 **10 métodos de estudo** | Pomodoro, Recordação ativa, Repetição espaçada, Técnica Feynman, Resolução de questões, Prática intercalada, Mapas mentais, Método Cornell, Perguntas socráticas e Simulado cronometrado. |
| 🧠 **Descobre o seu método** | Questionário inicial e depois **testa cada método** nas sessões. Ao fim de cada sessão você dá uma nota e faz um teste rápido de 3 questões; o motor adaptativo junta tudo e mostra o método que mais funciona para você. |
| 📅 **Plano da semana** | Monta a semana pelas suas horas/dias, pela ênfase do curso (Medicina: Natureza e Redação), pelo que mais cai no ENEM e pelos assuntos mais fracos. Revisão todo dia, redação 2× por semana e simulado. |
| ✅ **Questões estilo ENEM** | Criadas na hora pela IA (inéditas, com texto-base e 5 alternativas). A dificuldade se adapta. Modo treino (explica na hora) ou simulado (3 min por questão). Erros vão para o **caderno de erros**. Sem internet, usa o banco próprio. |
| 🃏 **Flashcards** | Repetição espaçada (SM-2, o princípio do Anki). Criados à mão ou pela IA. |
| ✍️ **Redação** | Correção pelas **5 competências** (0–200 cada), por texto ou **foto da folha**, com checagem da proposta de intervenção e exemplo de reescrita. Sugere temas para treinar. |
| 📈 **Progresso** | Domínio por área, matéria e assunto, sequência de dias 🔥, histórico de sessões e redações. |
| ⏰ **Lembretes** | “Me lembra de revisar genética amanhã às 19h”. |
| 📝 **Simulado ENEM** | Área completa (45), 1º dia, 2º dia ou mini (20), com tempo de prova, grade de questões, marcar para revisar e progresso salvo. Relatório por área, matéria e dificuldade, assuntos para estudar e nota **estimada** (não é a nota oficial: o ENEM usa TRI). |
| 📄 **Provas oficiais** | Link para as provas e gabaritos no site do INEP + folha de respostas digital. O gabarito oficial é digitado ou fotografado e a correção sai por área. |
| 🔔 **Avisos no celular** | Lembrete diário no horário escolhido (com o plano do dia e os flashcards) e aviso do relatório no domingo. Chegam com o app fechado (Web Push). |
| 📊 **Relatório da semana** | O que melhorou, o que caiu, o que reforçar e o melhor método, comparando com a semana anterior. |
| 🎯 **Metas e 🏅 conquistas** | Metas por semana/mês (questões, minutos, redações…), 18 medalhas e gráfico da evolução da redação. |
| 👥 **Painel do administrador** | Resumo do progresso de quem permitir (nunca as conversas). |

> As questões e temas criados pela IA são **inéditos para treino**, não são de provas oficiais.
> A Pitoquinha **não inventa** notas de corte, datas ou pesos de edital: eles mudam todo ano,
> então confira sempre o edital, o SISU e o site do INEP.

## Como colocar no ar no celular (Termux)

Do mesmo jeito que o JARVIS. No Termux:

```sh
cd ~
git clone https://github.com/joao-pedro-garcia/pitoquinha.git
cd pitoquinha
sh scripts/celular.sh
```

Depois, abra no **Chrome**: **http://localhost:3001**

- Da próxima vez, é só digitar **`pitoquinha`** no Termux (o atalho atualiza e liga tudo).
- A Pitoquinha usa a porta **3001** e o JARVIS a **3000**: os dois podem ficar ligados juntos.
- Para instalar como app: no Chrome, menu ⋮ → **Adicionar à tela inicial**.

### Abrir para outras pessoas (link grátis)

Com a Pitoquinha ligada e a **sua** conta já criada, numa **sessão nova** do Termux:

```sh
sh ~/pitoquinha/scripts/online.sh
```

Aparece um link `https://….trycloudflare.com`: mande para as pessoas. Ele funciona enquanto o seu
celular estiver ligado com o Termux aberto, e muda cada vez que você liga.

### Na internet, sem depender do celular (grátis)

Passo a passo em [`docs/HOSPEDAGEM.md`](docs/HOSPEDAGEM.md): Render (roda o app) + um repositório
privado no GitHub (guarda os dados de todo mundo, para nada se perder quando o servidor reinicia).

### Ligar a inteligência (grátis)

Na primeira vez (só o administrador) a Pitoquinha pede:

1. **Groq** (conversa, microfone e questões): console.groq.com → API Keys → Create API Key.
2. **Google Gemini** (enxergar fotos): aistudio.google.com → Get API key → Create API key.

Se o JARVIS já estiver no celular com essas chaves, aparece o botão **“Usar as chaves do
JARVIS”**: ela copia as chaves (testando cada uma) e o JARVIS continua intacto.

## Para quem programa

- Node puro (ESM, sem build, sem dependências). `npm start` → http://localhost:3001
- `npm test` → testes unitários (node:test).
- `npm run avaliar` → **prova com a IA de verdade** (roda no celular): dezenas de perguntas de estudante, nota e relatório `relatorio-avaliacao.md`.
- `npm run nuvem:enviar` → manda os dados do celular para a cópia na nuvem (veja docs/HOSPEDAGEM.md).
- `npm run e2e` → navegador real (Playwright, tela de celular) com **IA simulada** (`tests/e2e/mock-ai.js`).
- Estrutura: `server/study/` (catálogo do ENEM, métodos, motor adaptativo, flashcards, questões,
  plano, redação, rotas), `server/brain/` (cérebro, personalidade, visão, Groq/Gemini/Ollama),
  `public/` (app: `js/app.js` + telas em `js/ui/`). Detalhes em `CLAUDE.md`.
- Dados ficam em `data/` (fora do Git): perfil, progresso, flashcards, questões, redações,
  conversas e chaves criptografadas. Backup automático diário.
