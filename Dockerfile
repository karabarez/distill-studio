FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg python3 python3-pip python3-venv ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
RUN npx playwright install --with-deps chromium || true

ENV NEXT_PUBLIC_RUNTIME_MODE=local
ENV PORT=3000

RUN npm run build
EXPOSE 3000
CMD ["npm", "run", "start"]
