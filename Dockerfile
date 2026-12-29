# ── Build stage: install everything and build the client ────────────────────
FROM node:20-bookworm-slim AS build
WORKDIR /app

# Install deps first (better layer caching). Workspaces need every package.json.
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --no-audit --no-fund

# Build the client (Vite → client/dist).
COPY . .
RUN npm run build

# ── Run stage: the server runs from TS source via tsx and serves client/dist ─
FROM node:20-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV PUBLIC_DIR=/app/client/dist

# Bring over installed deps + server sources + the built client, nothing else.
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/shared ./shared
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist

# No need for root to serve a party game.
USER node

EXPOSE 3001

# Lightweight liveness probe (no curl in slim images - use Node).
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Run Node directly rather than through npm: `docker stop` then reaches the
# server itself, which warns players and exits at once instead of being killed
# after ten seconds.
CMD ["node", "--import", "tsx", "server/src/index.ts"]
