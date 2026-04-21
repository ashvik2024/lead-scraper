FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY server/package*.json ./server/
COPY frontend/package*.json ./frontend/

RUN npm install
RUN cd server && npm install && cd ..
RUN cd frontend && npm install && cd ..

COPY . .

RUN cd frontend && npm run build && cd ..

# ── Runtime image ─────────────────────────────────────────────────────────────
FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
COPY server/package*.json ./server/
RUN npm install --omit=dev
RUN cd server && npm install --omit=dev && cd ..

COPY --from=builder /app/server ./server
COPY --from=builder /app/frontend/dist ./frontend/dist
COPY --from=builder /app/crawler.js ./crawler.js
COPY --from=builder /app/extractor.js ./extractor.js
COPY --from=builder /app/config.js ./config.js
COPY --from=builder /app/utils ./utils

EXPOSE 3001

CMD ["node", "server/index.js"]
