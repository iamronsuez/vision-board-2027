#!/usr/bin/env bash
# Connect this app to a Supabase cloud project, apply migrations + seed, regenerate types.
# Usage:
#   SUPABASE_PROJECT_REF=xxxx SUPABASE_DB_PASSWORD=yyyy \
#   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
#   pnpm cloud:connect
set -euo pipefail

: "${SUPABASE_PROJECT_REF:?set SUPABASE_PROJECT_REF}"
: "${SUPABASE_DB_PASSWORD:?set SUPABASE_DB_PASSWORD}"
: "${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:?set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}"
URL="${NEXT_PUBLIC_SUPABASE_URL:-https://${SUPABASE_PROJECT_REF}.supabase.co}"

printf 'NEXT_PUBLIC_SUPABASE_URL=%s\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=%s\n' \
  "$URL" "$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" > .env.local
echo ".env.local -> $URL"

supabase link --project-ref "$SUPABASE_PROJECT_REF" --password "$SUPABASE_DB_PASSWORD"
supabase db push --include-seed --password "$SUPABASE_DB_PASSWORD" --yes
supabase gen types typescript --linked > types/database.ts
echo "Done. Demo login: demo@demo.dev / password123"
