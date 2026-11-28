# Pitoquinha na internet, sem depender do celular (grátis)

Com isto a Pitoquinha fica num **endereço fixo** (ex.: `https://pitoquinha.onrender.com`), funcionando
mesmo com o seu celular desligado. Tudo grátis: **GitHub** (guarda os dados) + **Render** (roda o app).

> ⚠️ Eu (Claude) não consegui abrir os sites do Render e do GitHub para conferir as regras atuais do
> plano grátis. Pelo que eu sei: o Render grátis não pede cartão, "dorme" depois de uns 15 minutos
> sem uso (a primeira abertura depois disso demora perto de 1 minuto) e apaga os arquivos ao
> reiniciar — por isso os dados ficam guardados no GitHub. **Confira na tela** se algo mudou.

## Por que os dados não se perdem
O servidor grátis apaga os arquivos quando reinicia. A Pitoquinha guarda uma cópia de **tudo**
(contas e o progresso de cada pessoa) num repositório **privado** seu no GitHub, 20 segundos depois
de cada mudança, e quando liga sem dados ela restaura dessa cópia sozinha.

## Passo a passo

### 1. Repositório privado para os dados (GitHub)
1. No GitHub: **+** → **New repository**.
2. Nome: `pitoquinha-dados` · marque **Private** · **Create repository**.

### 2. Token (senha só para esse repositório)
1. GitHub → sua foto → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Nome: `pitoquinha` · validade: a maior que der.
3. **Repository access** → **Only select repositories** → escolha **pitoquinha-dados**.
4. **Permissions** → **Repository permissions** → **Contents** → **Read and write**.
5. **Generate token** e **copie** (começa com `github_pat_`). Não cole no chat.

### 3. Chave fixa de criptografia
No Termux, cole e copie o resultado (64 letras/números):
```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Criar o servidor no Render
1. Abra **render.com** e entre com a conta do **GitHub**.
2. **New** → **Web Service** → escolha o repositório **pitoquinha** (branch `claude/opa-i42idp`, ou `main` depois de juntar).
3. Ele detecta o **Dockerfile**. Escolha o plano **Free**.
4. Em **Environment Variables**, adicione:

| Nome | Valor |
|---|---|
| `PITOQUINHA_SYNC_REPO` | `seu-usuario/pitoquinha-dados` |
| `PITOQUINHA_SYNC_TOKEN` | o token do passo 2 |
| `PITOQUINHA_SECRET_KEY` | a chave do passo 3 |
| `GROQ_API_KEY` | sua chave do Groq (opcional: dá para colar no app) |
| `GEMINI_API_KEY` | sua chave do Gemini (opcional: dá para colar no app) |
| `PITOQUINHA_TIMEZONE` | `America/Araguaina` |

5. **Create Web Service** e espere aparecer **Live** (alguns minutos).
6. Abra o endereço que o Render mostrar e **crie a SUA conta primeiro** (ela vira a do administrador).

### 5. Levar o que você já tem no celular (opcional)
No Termux, dentro da pasta `pitoquinha`, **antes** de abrir o site novo pela primeira vez:
```sh
PITOQUINHA_SYNC_REPO=seu-usuario/pitoquinha-dados PITOQUINHA_SYNC_TOKEN=cole_o_token npm run nuvem:enviar
```
Depois, no Render: **Manual Deploy** → **Restart**. Ele liga, encontra a cópia e restaura tudo
(sua conta, seu progresso). As chaves da IA do celular não vão (são cifradas com outra chave):
use `GROQ_API_KEY`/`GEMINI_API_KEY` ou cole de novo no app.

## Lembretes no celular com o servidor grátis
Enquanto o servidor "dorme", ele não manda lembretes. Para mantê-lo acordado, dá para usar um
serviço grátis que visita um endereço de tempos em tempos (ex.: cron-job.org ou UptimeRobot) a cada
10 minutos em `https://SEU-ENDERECO/api/health`. Confira se o limite de horas grátis do Render
cobre o mês inteiro antes de fazer isso.

## Alternativa: continuar no celular
Tudo continua funcionando no Termux como antes (`pitoquinha`) e, para outras pessoas, o link
temporário com `sh ~/pitoquinha/scripts/online.sh`.
