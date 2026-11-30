# syntax=docker/dockerfile:1
# NammaVazhi AI: production image that starts in no-key demo (mock) mode.
# Secrets are never baked in: no build args, no .env files (see .dockerignore).
# Provider mode and credentials are supplied only at run time via NAMMAVAZHI_* variables.

ARG NODE_IMAGE=node:24.19.0-bookworm-slim

# ---- Stage 1: install all dependencies and build ----
FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Install from the lockfile first so this layer is cached until dependencies change.
# The repository .npmrc keeps npm's cache in /app/.npm-cache (build stage only).
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit

COPY . .
RUN npm run build

# Drop dev dependencies so only runtime packages reach the final image.
RUN npm prune --omit=dev --no-audit && rm -rf .npm-cache

# ---- Stage 2: minimal runtime ----
FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    NAMMAVAZHI_PROVIDER_MODE=mock \
    PORT=3000 \
    HOSTNAME=0.0.0.0

COPY --from=build --chown=node:node /app/package.json /app/next.config.ts ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next

# Live-spend ledger (credit estimates only, no content). Writable by the app user and
# mounted as a volume in docker-compose.yml, so a restart never resets the credit cap.
RUN mkdir -p /app/.nammavazhi-usage && chown node:node /app/.nammavazhi-usage
VOLUME ["/app/.nammavazhi-usage"]

USER node
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

# Call next directly (no npm wrapper) so signals reach the server and shutdown is clean.
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
