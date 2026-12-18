FROM node:24-bookworm-slim AS classic
WORKDIR /classic
RUN npm install -g pnpm@10.4.1 --no-fund --no-audit
COPY package.json pnpm-lock.yaml ./
COPY patches ./patches
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec vite build

FROM node:24-bookworm-slim AS accounts
WORKDIR /srv
COPY sf-live/package.json sf-live/package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit
COPY sf-live/server ./server
COPY sf-live/tests ./tests
RUN node --test tests/*.test.mjs
COPY sf-live/public ./public
COPY --from=classic /classic/dist/public /srv/classic
ENV NODE_ENV=production SF_LEGACY_DIR=/srv/classic
EXPOSE 8080
CMD ["node","server/start.mjs"]
