# Spec: Vision Board 2027 Santiago

**Asistente:** Nova ("ilumina tus metas"), cálida y cercana, tutea.

**Pitch:** Un vision board con varias ideas para tu 2027 que se itera como un diseño: cada idea, o varias a la vez, se regenera, se fija o se cambia, Nova lo ajusta conversando, cada cambio queda en una línea de tiempo con ramas, y el muro de la sala muestra cómo evolucionan los sueños en vivo.

**Entrega obligatoria:** repo público en GitHub + URL pública en Vercel + proyecto Supabase conectado (usa DB, Auth, Storage, Edge Functions y Realtime).

## 1. Stack
- Next.js 15 (App Router, TypeScript), Tailwind. Deploy en Vercel.
- `@supabase/supabase-js` + `@supabase/ssr`.
- `qrcode.react` para el QR del muro.
- Supabase: Postgres, Auth (anónimo), Storage, Edge Functions (Deno), Realtime.
- Imágenes: fal.ai FLUX.1 schnell (imagen generada por idea) + Unsplash API (foto real por idea). Plan B de fotos: Openverse (sin clave). Plan C: solo FLUX. (Pexels descartado: tiene pausada la emisión de claves nuevas.)
- Asistente: API de Anthropic (Claude Opus 5.5, `claude-opus-5-5`) con `@anthropic-ai/sdk` + `zod` desde una Edge Function.

## 2. Variables y secretos
- Vercel / `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`.
- Secretos de la Edge Function (`supabase secrets set`): `UNSPLASH_ACCESS_KEY`, `FAL_KEY`, `ANTHROPIC_API_KEY`, y `PHOTO_PROVIDER` (`unsplash` | `openverse` | `none`). (`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` ya existen por defecto.)
- Nunca exponer `FAL_KEY`, `UNSPLASH_ACCESS_KEY` ni `ANTHROPIC_API_KEY` en el cliente.
- Activar **Anonymous sign-ins** en Auth > Providers.

## 3. Principio: todo es iterable
El tablero es un **árbol de versiones**. Cada cambio, por pequeño que sea, crea una versión nueva hija de la versión desde la que se hizo; nada se sobrescribe. Así se puede:
- **Iterar una idea o varias a la vez** (ver abajo), añadir y quitar ideas.
- **Iterar todo el tablero:** aplicar un estilo a todas las ideas no fijadas, o pedírselo a Nova en lenguaje natural.
- **Navegar:** línea de tiempo con todas las versiones, **volver** a cualquiera (mueve el `head`), **comparar** dos lado a lado y **bifurcar** (iterar desde una versión antigua crea una rama).
- **Ver la evolución en vivo:** el muro muestra el `head` de cada tablero y anima cada nueva versión.

### Modelo de un tablero: varias ideas
Un vision board reúne **varias ideas** (3 a 12), cada una de un área de vida: Salud, Viajes, Carrera, Amor y familia, Aprendizaje, Hogar, Creatividad, Finanzas. Cada idea es una tarjeta del collage con:
- `idea_id` estable (el mismo en todas las versiones), `area`, `title` (la meta) y `affirmation` (en presente);
- `image`: generada con FLUX `{url, prompt, style[]}`;
- `photo`: de Unsplash (u Openverse) `{url, query, page, credit, credit_url, source, license?}`;
- `locked` y `changed` (cambió respecto del padre, para resaltarla).

El `layout` de cada versión es `{ ideas: [...] }`, en el orden del collage (la primera es la grande). Guardar la versión completa como snapshot hace que volver, comparar y bifurcar sea trivial; `idea_id` permite seguir la historia de cada idea a través de las versiones.

### Cómo se itera
- **Una idea:** regenerar su imagen, aplicarle un estilo, cambiar su foto, editar su frase, fijarla o quitarla.
- **Varias ideas a la vez:** el usuario marca varias tarjetas y aplica la misma operación a todas (regenerar, otras fotos, estilo, fijar, quitar o pedírselo a Nova).
- **Todo el tablero:** estilo global o Nova sin selección.
- **El conjunto de ideas:** añadir una idea nueva (Nova propone área y frase) o quitar ideas.

## 4. Esquema SQL (migración)
```sql
create table public.boards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  title text not null default 'Mi 2027',
  coach_transcript jsonb not null default '[]',
  head_version_id uuid,      -- versión visible (la del muro)
  created_at timestamptz not null default now()
);

create table public.board_versions (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  parent_id uuid references public.board_versions(id), -- null = raíz; dos hijos = bifurcación
  n int not null,                         -- número correlativo (v1, v2…)
  op text not null,                       -- create | regenerate_tile | swap_photo | edit_affirmation | lock | restyle_all | nova
  label text not null,                    -- texto corto para la línea de tiempo: "más cálido", "otra foto", "Nova: con mi perro"
  modifiers text[] not null default '{}', -- estilos acumulados
  layout jsonb not null,                  -- { ideas: [ {idea_id, area, title, affirmation, image, photo, locked, changed} ] }
  status text not null default 'pending' check (status in ('pending','done','error')),
  error text,
  created_at timestamptz not null default now(),
  unique (board_id, n)
);
alter table public.boards add constraint boards_head_fk
  foreign key (head_version_id) references public.board_versions(id);

alter table public.boards enable row level security;
alter table public.board_versions enable row level security;
create policy "boards read" on public.boards for select using (true);
create policy "versions read" on public.board_versions for select using (true);
create policy "boards insert own" on public.boards for insert with check (auth.uid() = user_id);
-- board_versions y head_version_id solo los escriben las Edge Functions (service role).

alter publication supabase_realtime add table public.boards, public.board_versions;
```

## 5. Storage
- Bucket público `visions`, ruta `visions/{board_id}/{idea_id}/{version_n}-{image|photo}.jpg`. Solo suben las Edge Functions. Las fotos de Unsplash no se guardan aquí (se usan por URL directa, como exige Unsplash).

## 6. Edge Function `iterate` (una sola función para todas las operaciones)
**Entrada (POST, con JWT):**
```json
{ "board_id": "…", "from_version_id": "… | null", "op": "…", "idea_ids": ["…"], "args": { } }
```
`idea_ids` vacío = todas las ideas no fijadas. Toda operación por idea acepta varias ideas a la vez y produce **una sola versión**.
| op | args | qué hace |
|---|---|---|
| `create` | `{ideas:[{area,title,affirmation,prompt,query}]}` | Crea v1 con todas las ideas: una imagen FLUX y una foto (Unsplash) por idea, en paralelo. |
| `regenerate` | `{modifier?}` | Regenera la imagen de las ideas indicadas. |
| `swap_photo` | – | Siguiente foto del proveedor (`page`+1) para las ideas indicadas. |
| `edit_affirmation` | `{text}` | Cambia la frase de una idea (sin APIs). |
| `lock` | `{locked}` | Fija o libera las ideas indicadas (sin APIs). |
| `restyle` | `{modifier}` | Aplica el estilo y regenera las ideas indicadas (o todas). |
| `add_idea` | `{area, title?}` | Añade una idea (Nova completa frase, prompt y búsqueda) y genera sus imágenes. |
| `remove_idea` | – | Quita las ideas indicadas (no las fijadas). |
| `nova` | `{message}` | Llama a Claude (sección 7), que devuelve un plan de operaciones; se aplican juntas en una sola versión nueva. |
| `set_head` | `{version_id}` | **Volver**: solo mueve `boards.head_version_id`, no crea versión. |

**Pasos comunes:**
1. Validar JWT y que el tablero sea del usuario (403 si no). Máximo 100 versiones por tablero (429).
2. Padre = `from_version_id` o el `head` actual. Si el padre no es el `head`, la nueva versión es una **rama**.
3. Copiar `layout`, `affirmation` y `modifiers` del padre; marcar `changed=false` en todas las piezas.
4. Insertar la versión con `status='pending'` y apuntar `head_version_id` a ella (el muro ya la ve llegar).
5. Ejecutar solo lo que la operación toca, en paralelo (`Promise.allSettled`). Nunca tocar ideas con `locked=true`.
   - FLUX: `POST https://fal.run/fal-ai/flux/schnell`, header `Authorization: Key ${FAL_KEY}`, body `{prompt, image_size: "landscape_4_3", num_images: 1}`; descargar `images[0].url` y subir a Storage. Timeout 15 s.
   - Prompt de idea: `{idea.prompt}. Style: {idea.image.style}.` Sin texto en la imagen.
   - Fotos (proveedor según `PHOTO_PROVIDER`, por defecto `unsplash`):
     - **Unsplash** (principal): `GET https://api.unsplash.com/search/photos?query={idea.photo.query}&per_page=1&page={page}&orientation=landscape`, header `Authorization: Client-ID ${UNSPLASH_ACCESS_KEY}`. Guardar `results[0].urls.regular`, `user.name`, `user.links.html`, `links.html`. **No se sube a Storage**: Unsplash exige usar su URL directa (hotlink) y avisar la descarga con `GET links.download_location` (con la misma clave) cuando la foto entra al tablero. Crédito visible: "Foto de {nombre} en Unsplash", ambos con enlace y `?utm_source=vision_board&utm_medium=referral`. Modo demo: 50 peticiones por hora, suficiente para la demo.
     - **Openverse** (plan B, sin clave): `GET https://api.openverse.org/v1/images/?q={query}&page_size=1&page={page}`. Guardar `results[0].url`, `creator`, `license`, `license_version`, `foreign_landing_url`; mostrar autor y licencia CC.
     - **Solo FLUX** (plan C, `PHOTO_PROVIDER=none`): la "foto" de cada idea es una segunda imagen generada con el sufijo `"documentary photo, natural light"`.
     - Timeout 8 s; si el proveedor falla, la idea conserva su foto anterior.
6. Marcar `changed=true` en las ideas modificadas, `status='done'`. Si una imagen falla, la idea conserva la del padre y la versión queda `done` con `error` informativo (plan B: nunca se rompe el tablero).
7. Responder `{ version }`. CORS habilitado.

**Modificadores (whitelist):** `más cálido → warm golden tones` · `acuarela → watercolor painting` · `cinematográfico → cinematic lighting, film still` · `minimalista → minimalist, clean composition` · `vibrante → vibrant saturated colors` · `nocturno → night scene, city lights`.

## 7. Asistente "Nova" (API de Anthropic)
Nova ilumina tus metas: entrevista al inicio y luego es la forma conversacional de iterar el tablero. Tono cálido, cercano y entusiasta, en español de Chile, tutea, frases cortas.

### Edge Function `coach` (entrevista, antes de que exista el tablero)
Entrada `{ message, transcript, areas? }`. Paso 1: el usuario elige de 3 a 6 áreas de vida (chips). Paso 2: Nova propone una idea por área y pregunta, en máximo 2 turnos, por los detalles que hagan cada una más visual. Devuelve `ready: true` con `ideas: [{area, title, affirmation, prompt, query}]`; el usuario puede editar las frases antes de "Crear mi tablero". El cliente crea el `board` y llama `iterate` con `op: "create"`.

### Op `nova` dentro de `iterate` (iterar conversando)
El usuario escribe libre: "el viaje y la carrera de noche", "agrega una idea de hogar", "quita finanzas", "frases más cortas". Claude recibe todas las ideas (área, frase, prompt, estilos, locked), las ideas seleccionadas en la interfaz y el mensaje, y devuelve un **plan** que puede tocar varias ideas a la vez:

### Llamada a Claude (igual en ambas)
```ts
import Anthropic from "npm:@anthropic-ai/sdk";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk/helpers/zod";
import { z } from "npm:zod";
const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const res = await client.messages.parse({
  model: "claude-opus-5-5",
  max_tokens: 2000,
  output_config: { effort: "low", format: zodOutputFormat(Schema) },
  system: SYSTEM_PROMPT,
  messages,
});
if (res.stop_reason === "refusal" || !res.parsed_output) { /* respuesta amable genérica, sin cambios */ }
```
- `effort: "low"` para responder rápido en vivo. No enviar `thinking`, `temperature` ni prefill.
- Esquema del plan (`NovaPlan`): `reply` (máx. 2 frases), `label` (máx. 30 caracteres, para la línea de tiempo) y `changes[]`, donde cada cambio es `{idea_id, prompt?, style_add[]?, regenerate?, swap_photo?, affirmation?}`; además `add_ideas[]` `{area, title, affirmation, prompt, query}` y `remove_idea_ids[]`. Si hay ideas seleccionadas y el mensaje no nombra otras, el plan solo toca las seleccionadas.
- El servidor ignora cualquier idea fijada y aplica el plan como una sola versión con `op='nova'`.
- Esquema de la entrevista (`CoachReply`): `reply`, `ready`, `ideas[]` `{area, title, affirmation, prompt, query}`.

**System prompt (resumen):** "Eres Nova, una guía cálida y cercana que ayuda a personas en Santiago a imaginar sus ideas para 2027 y a iterar su vision board. Responde en español de Chile, tuteando, con entusiasmo y en máximo dos frases. Cambia solo lo que la persona pide y respeta las piezas fijadas. Los prompts de imagen van en inglés, visuales, sin texto, marcas ni personas reales. Si la meta es dañina o trata de otra persona sin su consentimiento, redirígela con cortesía."

**Guardas:** mensajes ≤ 300 caracteres; máximo 40 turnos con Nova por tablero; si Claude falla o tarda más de 12 s, se muestran los chips y botones de siempre (plan B).

## 8. Pantallas
### `/` Inicio
- `signInAnonymously()` automático.
- Chat con Nova: chips de áreas de vida (elegir 3 a 6), luego una idea propuesta por área con su frase editable y el botón "Crear mi tablero". Enlace "Prefiero escribir mis ideas" abre el formulario manual (nombre + una línea por idea).
- Al terminar: crear `board`, `iterate{op:"create"}`, redirigir a `/board/[id]`.

### `/board/[id]` Tablero iterable (el corazón de la demo)
- Título "Mi 2027 · N ideas" y la versión actual con su etiqueta.
- **Collage de ideas** (grid denso de 3 columnas; la primera idea ocupa 2×2). Cada tarjeta: imagen generada de fondo, foto de Unsplash en recuadro con su crédito, área y afirmación encima.
- **Acciones por idea** (barra en la tarjeta): Regenerar, Estilo (menú), Otra foto, Editar frase, Fijar, Quitar.
- **Selección múltiple:** casilla en cada tarjeta. Con 1 o más marcadas aparece una barra "N ideas seleccionadas" con Regenerar, Otras fotos, Fijar y Quitar; los chips de estilo y Nova pasan a actuar solo sobre las seleccionadas.
- **"+ Añadir idea"** al final del collage.
- Las ideas que cambiaron llevan anillo `mostaza` y las que se están generando, shimmer solo en ellas.
- **Chips de estilo** (todo el tablero o la selección) y **barra de Nova**.
- **Línea de tiempo** del tablero completo: miniatura del mosaico por versión, ramas en un segundo carril, y las acciones Ver, Volver aquí, Iterar desde aquí y Comparar.
- Realtime sobre `board_versions` y `boards` filtrado por `board_id`.

### `/wall` Muro de la sala (proyector)
- Grid con el `head` de cada tablero: mosaico en miniatura de sus ideas + áreas + nombre + badge "v5 · más cálido".
- Cuando llega una versión nueva, la tarjeta hace un fundido de la versión anterior a la nueva, se mueve al primer lugar y muestra la etiqueta de la iteración (anillo `mostaza` 5 s).
- Bajo cada tarjeta, una tira de las últimas 4 miniaturas: la evolución del sueño.
- Ticker inferior en vivo: "Camila aplicó acuarela · Diego le pidió a Nova 'más luz' · …".
- Panel QR fijo y contador "N sueños · M iteraciones".

## 9. Criterios de aceptación
- [ ] Desde un teléfono: QR, elegir áreas con Nova y tener un tablero con 3 a 6 ideas en menos de 15 s.
- [ ] Regenerar una idea cambia solo esa idea; las demás quedan idénticas.
- [ ] Marcar 2 ideas y aplicar "nocturno" cambia solo esas dos, en una sola versión.
- [ ] "Pídele a Nova: el viaje y la carrera de noche" toca solo esas ideas; "agrega una idea de hogar" añade una tarjeta nueva.
- [ ] Una idea fijada no cambia con estilos globales, selección múltiple ni Nova.
- [ ] Volver aquí cambia el tablero y el muro sin crear versión; iterar desde una versión antigua crea una rama visible.
- [ ] Comparar muestra dos versiones del tablero lado a lado con las ideas cambiadas resaltadas.
- [ ] El muro anima cada nueva versión sin recargar.
- [ ] Si fal, Unsplash/Openverse o Anthropic fallan, las ideas conservan sus imágenes anteriores y el tablero sigue usable.
- [ ] Ninguna clave aparece en el bundle del cliente; nadie puede iterar el tablero de otro (403).
- [ ] Repo público, URL de Vercel y README con pitch, arquitectura y capturas.

## 10. Orden de tareas
1. Proyecto Supabase (Anonymous sign-ins activado), repo público, Next.js en Vercel con primer deploy.
2. Migración SQL y bucket `visions`.
3. `iterate` con `create`, `regenerate`, `swap_photo`, `edit_affirmation`, `lock`, `add_idea`, `remove_idea`, `set_head` (todas con `idea_ids` múltiples); probar con curl.
4. `/board/[id]`: collage de ideas con acciones por idea, selección múltiple, añadir y quitar, Realtime.
5. Línea de tiempo: volver, iterar desde aquí (ramas) y comparar.
6. `restyle` + chips de estilo (todo o selección).
7. `/wall` con fundido, tira de evolución, ticker y QR.
8. `coach` + op `nova` (entrevista en `/` y barra "Pídele a Nova").
9. Deploy final, README, sembrar 2 o 3 tableros con varias versiones y ensayar la demo.

## 11. Guion de demo (75 s)
1. QR en pantalla: "Escaneen y cuéntenle a Nova sus ideas para 2027".
2. Elijo Salud, Viajes, Carrera, Familia y Hogar; Nova propone una idea por área y aparece mi tablero v1.
3. Fijo Familia, marco Viajes y Carrera y aplico "nocturno": solo cambian esas dos.
4. Le pido a Nova "agrega una idea de creatividad" y luego "todo más cálido" (la fijada no cambia).
5. Abro la línea de tiempo, comparo v1 con v5, vuelvo a v2 e itero desde ahí: aparece una rama.
6. Giro al muro: los tableros de la sala evolucionan en vivo.
7. Cierre: "Un sueño no se escribe una vez: se itera. Supabase guarda cada versión. Santiago 2027, en vivo."

## 12. Design system: dirección «Galería» (aprobada 2026-12-10)
Referencias: prototipo https://claude.ai/artifact/1fwCgutQe6AkZymLyuzoEv · direcciones https://claude.ai/artifact/Nkfo6tq8Pyk9ZyEaTPsvRM · DS https://claude.ai/artifact/2a5vaMZtfkLB4V7B7svAz2

Idea: blanco y limpio, tipo Pinterest. Las imágenes son las protagonistas; la interfaz casi desaparece. Un solo acento coral. El muro `/wall` usa la variante «Corcho» (polaroids clavadas).

`globals.css`:
```css
:root{
  --bg:#FFFFFF; --surface-soft:#FAF7F4; --chip:#F1ECE7; --ink:#221A14; --ink-muted:#7A6E66; --line:#EFEAE5;
  --accent:#E2765C; --on-accent:#FFFFFF; --accent-soft:#FCEDE8;
  --cork:#B98A5E; --polaroid:#FFFFFF;
  --radius-card:16px; --radius-panel:20px; --radius-pill:999px;
}
@media (prefers-color-scheme:dark){:root{--bg:#141110;--surface-soft:#1E1A17;--chip:#2E2824;--ink:#F4EEE8;--ink-muted:#B5A99F;--line:#2E2824;--accent-soft:#3A2520}}
```
- Fuentes (next/font/google): **Inter** 400/500/600 para todo. **Caveat** 700 solo en el muro (títulos y pies de polaroid).
- Tablero: masonry con CSS `columns: 2` (móvil), `3` (tablet), `4` (≥1180px); `column-gap:12px`; cada tarjeta `break-inside:avoid`, alturas variadas (220/240/280/320px), radio 16px, sin sombra.
- Tarjeta de idea: imagen a sangre; abajo un degradado negro con área (pequeña) y frase (Inter 600 15px, blanca); foto Unsplash como miniatura 64px arriba a la izquierda; círculo de selección arriba a la derecha (coral al marcar). Acciones (↻, Estilo, ⇄, ✎, Fijar, ✕) solo al pasar el mouse en escritorio; en móvil, botón «⋯» que abre una hoja inferior.
- Selección múltiple: mantener presionado (móvil) o clic en el círculo; barra coral suave arriba con las acciones para las N ideas.
- Nova: panel lateral fijo de 320px en escritorio (fondo `--surface-soft`, radio 20px) con estilos globales y el campo «Pídele a Nova»; en móvil, barra fija abajo solo con el campo y respuestas rápidas.
- Historial: botón pastilla «🕘 Historial · N versiones» que despliega la línea de tiempo (no ocupa pantalla por defecto).
- Muro `/wall` (Corcho): fondo `--cork` con puntos, cada tablero como polaroid blanca rotada ±2°, chincheta coral, pie en Caveat; el tablero recién cambiado con anillo coral. QR a la derecha.
- Reglas: un solo botón primario coral por pantalla; chips sin borde en `--chip`; crédito del fotógrafo siempre visible en la tarjeta o al pie.
