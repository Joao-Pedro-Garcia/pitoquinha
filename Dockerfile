# Pitoquinha num servidor (fora do celular). Node puro, sem dependências.
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY public ./public
COPY config ./config
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3001 \
    PITOQUINHA_LOG_TO_FILE=0
EXPOSE 3001
# Verificação de saúde simples (o servidor responde /api/health)
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "server/index.js"]
