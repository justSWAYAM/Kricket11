FROM node:24-bookworm-slim AS dependencies
WORKDIR /work
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/game-engine/package.json packages/game-engine/
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

FROM dependencies AS api
COPY database/editorial/grid-nations.json database/editorial/
COPY database/editorial/mystery-players.json database/editorial/
COPY database/prisma database/prisma
COPY prisma.config.ts .
COPY packages packages
COPY apps/api apps/api
RUN npm run generate && npm run build -w @cricket/api
ENV NODE_ENV=production
USER node
CMD ["node","apps/api/dist/server.js"]

FROM dependencies AS frontend
ENV API_ORIGIN=http://api:4011
COPY packages packages
COPY apps/web apps/web
RUN npm run build -w @cricket/web

FROM node:24-bookworm-slim AS web
WORKDIR /work
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0
COPY --from=frontend --chown=node:node /work/apps/web/.next/standalone ./
COPY --from=frontend /work/apps/web/.next/static ./apps/web/.next/static
COPY --from=frontend /work/apps/web/public ./apps/web/public
USER node
CMD ["node","apps/web/server.js"]
