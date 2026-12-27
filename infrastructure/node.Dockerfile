FROM node:24-alpine AS base
WORKDIR /work
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk upgrade --no-cache && apk add --no-cache openssl ca-certificates

FROM base AS dependencies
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

FROM base AS runtime
# No package manager or its dependency tree is needed in a serving container.
RUN rm -rf /usr/local/lib/node_modules /opt/yarn-* && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/corepack
ENV NODE_ENV=production
USER node

FROM runtime AS migration
COPY --from=api /work/node_modules ./node_modules
COPY --from=api /work/prisma.config.ts ./
COPY --from=api /work/database/prisma ./database/prisma
CMD ["node","node_modules/prisma/build/index.js","migrate","deploy"]

FROM dependencies AS api-deps
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --workspace=@cricket/api --no-audit --no-fund

FROM runtime AS production-api
COPY --from=api-deps /work/node_modules ./node_modules
COPY --from=api /work/node_modules/.prisma ./node_modules/.prisma
COPY --from=api /work/packages ./packages
COPY --from=api /work/apps/api/package.json ./apps/api/
COPY --from=api /work/apps/api/dist ./apps/api/dist
COPY --from=api /work/database/editorial ./database/editorial
CMD ["node","apps/api/dist/server.js"]

FROM runtime AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0
COPY --from=frontend --chown=node:node /work/apps/web/.next/standalone ./
COPY --from=frontend /work/apps/web/.next/static ./apps/web/.next/static
COPY --from=frontend /work/apps/web/public ./apps/web/public
USER node
CMD ["node","apps/web/server.js"]
