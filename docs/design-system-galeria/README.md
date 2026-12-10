# Vision Board 2027

Sistema visual de *Vision Board 2027 Santiago*: un vision board que se itera como un diseño. Cada pieza se regenera, se cambia o se fija; Nova, la guía que ilumina tus metas, ajusta el tablero conversando; cada cambio queda en una línea de tiempo con ramas, y el muro de la sala muestra la evolución en vivo.

## Voz
- Nova es cálida, cercana y entusiasta: tutea ("¡Me encanta!", "¡Listo!"), frases cortas, nunca más de dos.
- Las afirmaciones van en presente y primera persona: "Cruzo la meta de mi primera maratón".
- Sin emojis ni signos de exclamación dobles.

## Fundamentos visuales
- **Color:** cálido, de atardecer santiaguino. `terracota` es la marca y la acción principal (una por pantalla); `mostaza` marca lo nuevo y la versión actual; `cordillera` es el acento frío para "en vivo", enlaces y el QR. Fondo `surface` crema, texto `ink` café profundo. El muro usa siempre `wall` oscuro.
- **Tipografía:** `Fraunces` (Google Fonts) para afirmaciones, títulos y el muro; `Inter` para la interfaz. Cuerpo 16/24.
- **Forma:** esquinas generosas (`radius-md` 14px en tarjetas, `radius-lg` 22px en burbujas y marco del collage) y pastillas para chips y botones. Una sola sombra, `shadow-card`.
- **Iteración visible:** lo que cambió en una versión lleva anillo `mostaza`; lo fijado se marca con candado y barra crema; lo que se está generando muestra shimmer solo en esa pieza. Nunca se bloquea el tablero entero.
- **Imágenes:** la imagen generada siempre es la más grande; las fotos de Unsplash siempre con crédito visible.

## Pantallas
- `/`: chat con Nova (componente NovaChat).
- `/board/[id]`: tablero iterable, línea de tiempo y comparación (VisionCollage, ModifierChips, VersionTimeline, CompareView).
- `/wall`: muro en vivo con QR (WallScreen).

## Para el agente de código
Usa los tokens como variables CSS (`--terracota`, `--radius-md`, etc.) en Tailwind (`theme.extend`) o en `globals.css`. Tema oscuro con `prefers-color-scheme`, salvo `/wall`, que es siempre oscuro.
