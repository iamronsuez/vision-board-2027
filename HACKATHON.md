# Supabase Builder Day — plan de 60 minutos

Stack: **Next.js 16 (App Router) + Supabase (Auth, Postgres + RLS, Realtime) + Tailwind + shadcn/ui**, pnpm.

## Arranque (≈2 min — dependencias ya instaladas)

**Opción A — Supabase cloud** (también sirve para el deploy):

```bash
SUPABASE_PROJECT_REF=<ref> SUPABASE_DB_PASSWORD=<pwd> \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<sb_publishable_...> \
pnpm cloud:connect   # escribe .env.local, link, db push + seed, genera tipos
pnpm dev             # http://localhost:3000
```
Después de cada migración nueva: `pnpm db:push && pnpm db:types:remote`.
En el dashboard → Auth → Providers → Email: desactivar "Confirm email" para que el sign-up entre directo.

**Opción B — Supabase local** (la VM de Podman tiene ~3.7 GB: corre solo este stack):

```bash
pnpm db:start && pnpm env:local && pnpm dev
```
Studio local: http://127.0.0.1:56323 · Emails: http://127.0.0.1:56324

- Usuario demo (ambas opciones): `demo@demo.dev` / `password123`
- Ejemplo CRUD con RLS: http://localhost:3000/protected/items

## Timeline

| Min | Qué | Salida |
|---|---|---|
| 0–5 | Idea + 1 frase de pitch + 3 pantallas máximo | Nota en `.context/todos.md` |
| 5–15 | Esquema: `pnpm db:new <nombre>` → tablas + RLS → `pnpm db:reset` → `pnpm db:types` | Migración + `types/database.ts` |
| 15–40 | Feature principal (copiar patrón de `app/protected/items/page.tsx`) | Flujo feliz funcionando |
| 40–50 | Wow factor: Realtime / Storage / Edge Function / IA | 1 cosa vistosa |
| 50–55 | Deploy (ver abajo) | URL pública |
| 55–60 | Demo: guion de 90 s, datos de seed bonitos | Pitch listo |

**Regla:** a los 40 min se congela el alcance. Solo se pule y se despliega.

## Comandos

| Comando | Para qué |
|---|---|
| `pnpm db:new <nombre>` | Nueva migración en `supabase/migrations/` |
| `pnpm db:reset` | Re-aplica migraciones + `supabase/seed.sql` |
| `pnpm db:types` | Regenera tipos TS desde la DB local |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | Verificación |

## Recetas rápidas

**Realtime** (componente cliente):
```ts
const supabase = createClient(); // @/lib/supabase/client
supabase.channel("items").on("postgres_changes",
  { event: "*", schema: "public", table: "items" },
  () => router.refresh()).subscribe();
```
Para tablas nuevas: `alter publication supabase_realtime add table public.<tabla>;`

**RLS por dueño** (copiar de `supabase/migrations/20261210000000_init.sql`): columna `user_id uuid default auth.uid()` + 4 policies `(select auth.uid()) = user_id`.

**Storage**: crear bucket en migración (`insert into storage.buckets (id, name, public) values ('uploads','uploads',true);`) y subir con `supabase.storage.from('uploads').upload(path, file)`.

**Edge Function**: `supabase functions new <nombre>` → `supabase functions serve`.

## Deploy (≈5 min)

1. Si usaste la opción A, la DB ya está en la nube. Si no: `pnpm cloud:connect` (ver arriba).
2. `vercel` → agregar `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` → `vercel --prod`.
3. En Supabase → Auth → URL Configuration: poner la URL de Vercel como Site URL / Redirect URL.

## Notas

- Analytics de Supabase está desactivado en `supabase/config.toml` (su contenedor se colgaba al arrancar).
- La confirmación de email está desactivada en local: el sign-up entra directo.
