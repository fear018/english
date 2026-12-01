#!/bin/sh
# Container entry point (see Dockerfile). Every step is idempotent, so restarts are safe.
set -e
pnpm db:migrate
pnpm profiles:import
pnpm curriculum:sync
cd apps/server
exec ./node_modules/.bin/tsx --conditions=source src/index.ts
