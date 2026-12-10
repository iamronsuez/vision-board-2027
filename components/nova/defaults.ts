import type { IdeaSeed } from "@/lib/board";

/** Plan B ideas per area (used by the manual form and when Nova is unavailable). */
const AREA_DEFAULTS: Record<string, { en: string; title: string; affirmation: string; prompt: string; query: string }> = {
  Salud: {
    en: "health",
    title: "Correr mi primera maratón",
    affirmation: "Cruzo la meta de mi primera maratón",
    prompt: "runner crossing a marathon finish line at sunrise in Santiago, Andes mountains behind",
    query: "marathon runner sunrise",
  },
  Viajes: {
    en: "travel",
    title: "Conocer la Patagonia",
    affirmation: "Camino frente a las Torres del Paine al amanecer",
    prompt: "hiker in front of Torres del Paine granite towers at dawn, Patagonia",
    query: "patagonia torres del paine",
  },
  Carrera: {
    en: "career",
    title: "Lanzar mi propio proyecto",
    affirmation: "Lanzo el proyecto que siempre soñé",
    prompt: "bright modern studio workspace with a launch celebration, city skyline at golden hour",
    query: "startup team celebration",
  },
  "Amor y familia": {
    en: "family",
    title: "Más tiempo en familia",
    affirmation: "Comparto domingos largos con mi familia",
    prompt: "family picnic in a sunny park with mountains in the background, warm afternoon",
    query: "family picnic park",
  },
  Aprendizaje: {
    en: "learning",
    title: "Aprender un idioma nuevo",
    affirmation: "Converso con soltura en un idioma nuevo",
    prompt: "cozy reading nook with open notebooks and books in several languages, soft morning light",
    query: "studying books cafe",
  },
  Hogar: {
    en: "home",
    title: "Un hogar con luz y plantas",
    affirmation: "Vivo en un hogar luminoso lleno de plantas",
    prompt: "bright apartment living room full of plants, large windows facing the Andes",
    query: "bright living room plants",
  },
  Creatividad: {
    en: "creativity",
    title: "Pintar todas las semanas",
    affirmation: "Pinto cada semana y lo disfruto",
    prompt: "artist studio with colorful canvases and paint brushes, sunlight through the window",
    query: "artist painting studio",
  },
  Finanzas: {
    en: "finances",
    title: "Ahorrar para mis sueños",
    affirmation: "Ahorro con calma para lo que más quiero",
    prompt: "calm desk with a growing plant in a glass jar of coins, soft natural light",
    query: "savings plant coins",
  },
};

export function defaultIdea(area: string): IdeaSeed {
  const d = AREA_DEFAULTS[area] ?? AREA_DEFAULTS.Salud;
  return { area, title: d.title, affirmation: d.affirmation, prompt: d.prompt, query: d.query };
}

/** Builds a seed from a free-text line (manual form, no Nova). */
export function seedFromLine(area: string, line: string): IdeaSeed {
  const d = AREA_DEFAULTS[area] ?? AREA_DEFAULTS.Salud;
  const text = line.trim();
  return {
    area,
    title: text,
    affirmation: text,
    prompt: `Aspirational vision board image about ${d.en}: "${text}". ${d.prompt}. No text, no logos.`,
    query: d.query,
  };
}
