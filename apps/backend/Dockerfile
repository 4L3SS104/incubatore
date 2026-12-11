# Backend Nido (NestJS + Prisma). Build dal root del monorepo:
#   docker build -f apps/backend/Dockerfile .
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && apt-get clean \
  && corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/
RUN pnpm install --frozen-lockfile --filter backend

COPY apps/backend apps/backend
RUN pnpm --filter backend build

WORKDIR /app/apps/backend
ENV NODE_ENV=production
EXPOSE 3000
# All'avvio: migrazioni, seed (idempotente) e server.
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && pnpm exec prisma db seed && node dist/main.js"]
