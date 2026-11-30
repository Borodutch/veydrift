# Every Veydrift service on Tugport builds from this file at the repo root, each with
# its own target (backend, mission-report-generator, frontend, stats,
# chicken-burn-listener). The layer order is chosen for caching; read
# docs/deployment.md#docker-builds before changing it.

FROM oven/bun:1.4.5-debian@sha256:3dddea58e1f8f2240eca906b023fedb944f9a8352515a35309fd0c879fe00aaa AS bun

# Node.js 22.23.5 (Nov 2026 security release), Bun 1.4.5, and fontconfig with the
# DejaVu fonts for the OG-card renderer (sharp). Cached until this block changes.
FROM node:22.23.5-bookworm-slim@sha256:e9f565d32859f0cbfb52125eafe8be39390f24dac302dc3cdf566e8ba3ab21ee AS base
# The image's bundled npm is dropped: every stage installs and runs with Bun or plain
# node, and npm's own dependencies carry CVEs no Node 22 release fixes.
# `apt-get upgrade` pulls Debian security fixes (bookworm-security) the image tag
# doesn't ship yet; the layer is cached, so a later DSA needs a no_cache redeploy.
RUN apt-get update \
  && apt-get upgrade -y \
  && apt-get install -y --no-install-recommends ca-certificates fontconfig fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/* \
    /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
ENV NODE_ENV=production PATH=/app/node_modules/.bin:$PATH
WORKDIR /app

# Dependencies, keyed only on the lockfile and the workspace manifests, so a code
# change reuses this layer (and the image layer it exports) as is.
FROM base AS install
COPY --parents package.json bun.lockb apps/*/package.json packages/*/package.json ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
  NODE_ENV=development bun install --frozen-lockfile

# The shared packages every app imports.
FROM install AS deps
COPY tsconfig.base.json ./
COPY packages packages

# Bun runs the TypeScript sources directly; type checks run in CI, not here.
FROM deps AS backend
COPY apps/backend apps/backend
# Tugport passes the deployed commit as GIT_SHA; declared last so only this step reruns.
ARG GIT_SHA
RUN sh apps/backend/scripts/write-build-sha.sh
WORKDIR /app/apps/backend
CMD ["bun", "run", "start"]

FROM backend AS mission-report-generator
CMD ["bun", "run", "mission-report:generator"]

FROM deps AS chicken-burn-listener
COPY apps/chicken-burn-listener apps/chicken-burn-listener
WORKDIR /app/apps/chicken-burn-listener
CMD ["bun", "run", "start"]

# stats and stats-api run the same image with different environments.
FROM deps AS stats
COPY apps/backend apps/backend
COPY apps/stats apps/stats
RUN cd apps/stats && bun run build
WORKDIR /app/apps/stats
CMD ["bun", "run", "start"]

# The frontend's prebuild step (image variants) depends only on public/, so it runs
# in its own stage, off the shared packages, and stays cached across code changes.
FROM install AS frontend-public
COPY apps/frontend/scripts/generate-image-variants.mjs apps/frontend/scripts/
COPY apps/frontend/public apps/frontend/public
RUN cd apps/frontend && node scripts/generate-image-variants.mjs

# Of public/ the bundle only imports the image-size manifest the prebuild step writes.
FROM deps AS frontend-build
COPY --from=frontend-public /app/apps/frontend/public/assets/game/sizes/manifest.json apps/frontend/public/assets/game/sizes/
COPY apps/backend apps/backend
COPY --exclude=public apps/frontend apps/frontend
# Vite bakes these into the bundle; Tugport passes the service's values as build args.
ARG VITE_REOWN_PROJECT_ID
ARG VITE_VEYDRIFT_API_URL
ARG VITE_VEYDRIFT_CHAIN
ARG VITE_VEYDRIFT_MIGRATION_CONTRACT_ADDRESS
ARG VITE_VEYDRIFT_PAID_ALLIANCE_INVITE_ADDRESS
ARG VITE_VEYDRIFT_REFERRAL_SYSTEM_ADDRESS
ARG VITE_VEYDRIFT_SETTLEMENT_ADDRESS
ARG VITE_VEYDRIFT_SURFACE
# `bun run build` without its prebuild step, which frontend-public already ran, and
# without copying public/ into dist/: the frontend stage does that from a cached layer.
RUN cd apps/frontend && VEYDRIFT_PUBLIC_FROM_IMAGE=1 vite build

# Headless Chromium for the prerender step below, built off the dependency install so it
# stays cached until the lockfile changes.
FROM install AS chromium
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium \
  && rm -rf /var/lib/apt/lists/*

# Search engines and AI crawlers that don't run JavaScript get pages as headless Chromium
# renders them (scripts/prerender.mjs): the home page into index.html, the docs chapters
# and the battle calculator into their own files. app.html keeps the empty app, which
# every other page boots from (serve.mjs). A new docs chapter goes in this list and in
# apps/frontend/public/sitemap.xml (scripts/dockerfile.test.mjs checks they match).
FROM chromium AS frontend-prerender
COPY --from=frontend-build /app/apps/frontend/dist apps/frontend/dist
COPY apps/frontend/scripts/prerender.mjs apps/frontend/scripts/
RUN cd apps/frontend && cp dist/index.html dist/app.html \
  && CHROME_PATH=/usr/bin/chromium node scripts/prerender.mjs dist / /calculator \
    /docs /docs/concepts /docs/catalogs /docs/formulas /docs/mechanics /docs/contracts

# The large, rarely changing game art (public/, and its copy in dist/ without the
# unpublished whitepaper) goes in first, ahead of the shared packages, so a code or
# packages change only adds the small layers after it.
FROM install AS frontend
COPY --from=frontend-public /app/apps/frontend/public apps/frontend/public
COPY --from=frontend-public --exclude=whitepaper.pdf /app/apps/frontend/public apps/frontend/dist
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/backend apps/backend
COPY --exclude=public apps/frontend apps/frontend
COPY --from=frontend-prerender /app/apps/frontend/dist apps/frontend/dist
WORKDIR /app/apps/frontend
CMD ["bun", "run", "serve"]
