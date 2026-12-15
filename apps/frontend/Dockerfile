# Frontend Nido: build con Vite, servito da nginx che fa anche da proxy verso il backend.
#   docker build -f apps/frontend/Dockerfile .
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/frontend/package.json apps/frontend/
RUN pnpm install --frozen-lockfile --filter frontend
COPY apps/frontend apps/frontend
# Chiave PrimeUI (Community License): serve al momento della build, finisce nel JavaScript del browser.
ARG VITE_PRIMEUI_LICENSE=
ENV VITE_PRIMEUI_LICENSE=$VITE_PRIMEUI_LICENSE
RUN pnpm --filter frontend build

FROM nginx:1.27-alpine
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/frontend/dist /usr/share/nginx/html
EXPOSE 80
