# The whole app in one container (the database runs in its own): `docker compose up`.
# No API keys needed: stories, translations and grammar are precomputed in the repository.
FROM node:24-alpine

WORKDIR /app
RUN corepack enable

# Dependencies first, so source edits do not reinstall them.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @engt/web build

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3001 \
    WEB_DIR=/app/apps/web/dist
EXPOSE 3001

# Migrate, load the word and grammar lists and the stories, then serve the app.
CMD ["sh", "scripts/docker-start.sh"]
