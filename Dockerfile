FROM node:24-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.34.10 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/cricket-engine/package.json packages/cricket-engine/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm --filter @krikbuzz/contracts build \
 && pnpm --filter @krikbuzz/cricket-engine build \
 && pnpm --filter @krikbuzz/web build \
 && pnpm --filter @krikbuzz/api build

FROM node:24-alpine AS runner
RUN corepack enable && corepack prepare pnpm@10.34.10 --activate
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=build /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/contracts/package.json ./packages/contracts/
COPY --from=build /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /app/packages/contracts/node_modules ./packages/contracts/node_modules
COPY --from=build /app/packages/cricket-engine/package.json ./packages/cricket-engine/
COPY --from=build /app/packages/cricket-engine/dist ./packages/cricket-engine/dist
COPY --from=build /app/packages/cricket-engine/node_modules ./packages/cricket-engine/node_modules
COPY --from=build /app/apps/api/package.json ./apps/api/
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/src/database/migrations ./apps/api/dist/database/migrations
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/web/dist ./apps/web/dist

EXPOSE 3000
CMD ["sh", "-c", "node apps/api/dist/database/migrate.js && node apps/api/dist/database/seed.js && node apps/api/dist/main.js"]
