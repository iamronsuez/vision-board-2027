<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project: Supabase Builder Day hackathon (60 min)

Read `HACKATHON.md` first. Speed over polish, but keep the build green.

- Supabase clients: `@/lib/supabase/server` (server components, server actions, route handlers) and `@/lib/supabase/client` (client components). Both are typed with `Database` from `@/types/database` — run `pnpm db:types` after every migration.
- Schema changes only via migrations: `pnpm db:new <name>`, then `pnpm db:reset`. Every new table gets RLS enabled + policies in the same migration.
- Data pattern to copy: `app/protected/items/page.tsx` (server component reads, server actions write, `revalidatePath`).
- UI: shadcn/ui components in `components/ui`, Tailwind. Add more with `pnpm dlx shadcn@latest add <component>`.
- Local Supabase uses ports 563xx (API 56321, DB 56322, Studio 56323) to avoid clashing with other local projects. Never change them back to 543xx.
- Verify before calling work done: `pnpm typecheck && pnpm lint`.

## Product docs (`docs/`)

Vision board con la asistente Nova. Antes de construir UI o backend, lee:

- `docs/vision-board-spec-galeria.md`: spec vigente (dirección visual «Galería»). `docs/vision-board-spec.md` es la versión anterior.
- `docs/design-system-galeria/`: tokens (`tokens.json`), README y componentes con preview (GalleryBoard, NovaChat, VersionTimeline, CompareView, ModifierChips, WallScreen). `docs/design-system/` es la versión anterior.
- `docs/prototipo-galeria.html`: prototipo clicable de referencia (ábrelo en el navegador). `docs/prototipo.html` es el anterior.
- `docs/arquitectura.html`: arquitectura y flujo (Supabase, Edge Functions `coach` e `iterate`, Realtime, FLUX, Unsplash, Claude).
- `docs/direcciones-visuales.html`: direcciones visuales evaluadas.
