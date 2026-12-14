// Edge Function `iterate` — every board operation creates (at most) one new version (spec §6).
import { json, preflight } from "../_shared/cors.ts";
import { Timing } from "../_shared/timing.ts";
import { adminClient, getUser, publicStorageUrl, type Admin } from "../_shared/supabase.ts";
import { generateAndStore } from "../_shared/fal.ts";
import { findPhotoRemote } from "../_shared/photos.ts";
import { background, catalogue, visionUrl } from "../_shared/library.ts";
import { checkUpload, completeIdea, novaPlan, type OnReply } from "../_shared/nova.ts";
import { sseResponse, wantsStream } from "../_shared/stream.ts";
import {
  AREA_EN,
  AREAS,
  MAX_IDEAS,
  MAX_SNAPS,
  composePrompt,
  MODIFIERS,
  type Idea,
  type IdeaSeed,
  type IterateOp,
  type Design,
  type Layout,
  type VersionOp,
} from "../_shared/types.ts";

const MAX_VERSIONS = 100;
const STALE_PENDING_MS = 3 * 60_000;
const MAX_NOVA_TURNS = 40;
const MAX_MESSAGE = 300;
const OPS: IterateOp[] = [
  "create",
  "regenerate",
  "swap_photo",
  "edit_affirmation",
  "lock",
  "restyle",
  "add_idea",
  "remove_idea",
  "nova",
  "upload",
  "set_head",
  "snap",
  "design",
];

type Body = {
  board_id?: string;
  from_version_id?: string | null;
  op?: IterateOp;
  idea_ids?: string[];
  args?: Record<string, unknown>;
};

type VersionRow = {
  id: string;
  board_id: string;
  parent_id: string | null;
  n: number;
  op: VersionOp;
  label: string;
  modifiers: string[];
  layout: Layout;
  status: string;
  error: string | null;
  created_at: string;
};

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const str = (v: unknown, max: number): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;

function newIdea(seed: IdeaSeed): Idea {
  return {
    idea_id: crypto.randomUUID(),
    area: seed.area,
    title: seed.title.slice(0, 80),
    affirmation: seed.affirmation.slice(0, 140),
    image: { url: null, prompt: seed.prompt, style: [] },
    photo: {
      url: null,
      query: seed.query,
      page: 1,
      credit: null,
      credit_url: null,
      source: null,
      license: null,
    },
    locked: false,
    changed: true,
  };
}

function parseSeeds(v: unknown): IdeaSeed[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      const area = str(o.area, 40);
      const title = str(o.title, 80);
      if (!area || !title) return null;
      const en = AREA_EN[area] ?? area;
      return {
        area,
        title,
        affirmation: str(o.affirmation, 140) ?? title,
        prompt: str(o.prompt, 400) ?? `An inspiring, aspirational scene about ${en}: ${title}`,
        query: str(o.query, 60) ?? en,
      };
    })
    .filter((s): s is IdeaSeed => s !== null);
}

const BGS = ["corcho", "crema", "blanco", "pizarra"] as const;
const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

/** Validates a free-collage design; drops tiles that aren't on the board. */
function parseDesign(v: unknown, lay: Layout): Design {
  const o = (v ?? {}) as Record<string, unknown>;
  const ids = new Set([...lay.ideas.map((i) => i.idea_id), ...(lay.snaps ?? []).map((s) => `snap:${s.snap_id}`)]);
  const items = (Array.isArray(o.items) ? o.items : [])
    .slice(0, 60)
    .map((x) => (x ?? {}) as Record<string, unknown>)
    .filter((x) => typeof x.id === "string" && ids.has(x.id))
    .map((x) => ({
      id: x.id as string,
      x: num(x.x, -0.3, 1.3, 0.5),
      y: num(x.y, -0.3, 1.3, 0.5),
      w: num(x.w, 0.03, 1.2, 0.25),
      r: num(x.r, -180, 180, 0),
      z: Math.round(num(x.z, 0, 10_000, 0)),
    }));
  return {
    aspect: num(o.aspect, 0.5, 2.2, 1.5),
    bg: (BGS as readonly unknown[]).includes(o.bg) ? (o.bg as Design["bg"]) : "corcho",
    frame: o.frame === "foto" ? "foto" : "polaroid",
    captions: o.captions !== false,
    items,
  };
}

/**
 * Work collector: runs media jobs in parallel and records failures without breaking the board.
 * Images gate the version; photos can be `deferred` (they land in a follow-up update) so a slow
 * photo search never holds the board hostage. `onProgress` fires as each image lands.
 */
class Work {
  jobs: Promise<void>[] = [];
  deferred: Promise<void>[] = [];
  deferredIdeas = new Set<string>();
  errors: string[] = [];
  onProgress?: () => void;
  timing?: Timing;
  private landed = 0;
  /** Photo URLs already on the board — the library never hands out the same one twice. */
  usedPhotos = new Set<string>();
  constructor(
    private admin: Admin,
    private boardId: string,
    private n: number,
    private deferPhotos = false,
  ) {}

  image(idea: Idea) {
    const prev = idea.image.url;
    this.jobs.push(
      generateAndStore(this.admin, {
        boardId: this.boardId,
        ideaId: idea.idea_id,
        n: this.n,
        kind: "image",
        ref: idea.image.ref ?? null,
        prompt: idea.image.ref
          ? composePrompt(idea.image, "Keep the face and identity of the person in the reference photo")
          : composePrompt(idea.image),
      }).then(
        (url) => {
          idea.image.url = url;
          delete idea.image.uploaded;
          this.timing?.mark(`img${++this.landed}`);
          this.onProgress?.();
          // Catalogue our own generation in the library (kind "generated"), in the background —
          // never images made from someone's photo (their likeness stays on their board).
          if (!idea.image.ref)
            background(
              catalogue(this.admin, { kind: "generated", url, source: "flux", query: idea.image.prompt, area: idea.area }),
            );
        },
        (err) => {
          idea.image.url = prev; // keep the parent's image (plan B)
          this.errors.push(`imagen ${idea.area}: ${err instanceof Error ? err.message : err}`);
        },
      ),
    );
  }

  photo(idea: Idea, page: number) {
    const job = findPhotoRemote(this.admin, {
      query: idea.photo.query,
      page,
      boardId: this.boardId,
      ideaId: idea.idea_id,
      n: this.n,
      image: idea.image,
      area: idea.area,
      exclude: [...this.usedPhotos],
    }).then(
      (photo) => {
        idea.photo = photo;
        if (photo.url) this.usedPhotos.add(photo.url);
      },
      (err) => {
        // keep the previous photo (or none) — only the page counter stays as it was
        const msg = `foto ${idea.area}: ${err instanceof Error ? err.message : err}`;
        if (this.deferPhotos) console.warn(msg);
        else this.errors.push(msg);
      },
    );
    if (this.deferPhotos) {
      this.deferred.push(job);
      this.deferredIdeas.add(idea.idea_id);
    } else {
      this.jobs.push(job);
    }
  }

  async run(timing?: Timing) {
    const t0 = performance.now();
    const times: number[] = [];
    await Promise.allSettled(this.jobs.map((j) => j.then(() => times.push(performance.now() - t0))));
    if (timing) {
      timing.set("jobs", this.jobs.length);
      timing.set("deferred_photos", this.deferred.length);
      if (times.length) timing.set("job_slowest", Math.max(...times));
      if (times.length) timing.set("job_fastest", Math.min(...times));
    }
  }
}

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

Deno.serve((req) => {
  const early = preflight(req);
  if (early) return early;
  // `Accept: text/event-stream` → SSE: Nova's reply deltas (op nova), then `done` with the
  // usual JSON body ({version, reply?}) or `error` ({status, error}). See _shared/stream.ts.
  return wantsStream(req) ? sseResponse((onReply) => handle(req, onReply)) : handle(req);
});

async function handle(req: Request, onReply?: OnReply): Promise<Response> {
  const timing = new Timing("iterate");
  try {
    const user = await getUser(req);
    if (!user) throw new HttpError(401, "Sesión inválida");

    const body = (await req.json().catch(() => ({}))) as Body;
    const op = body.op;
    if (!body.board_id || !op || !OPS.includes(op)) throw new HttpError(400, "board_id y op son obligatorios");
    const ideaIds = Array.isArray(body.idea_ids) ? body.idea_ids.filter((x) => typeof x === "string") : [];
    const args = body.args ?? {};

    const admin = adminClient();
    const { data: board } = await admin.from("boards").select("*").eq("id", body.board_id).maybeSingle();
    if (!board) throw new HttpError(404, "Tablero no encontrado");
    if (board.user_id !== user.id) throw new HttpError(403, "Este tablero no es tuyo");

    // ---- set_head: "Volver" only moves the head, never creates a version.
    if (op === "set_head") {
      const versionId = str(args.version_id, 64);
      const { data: v } = await admin
        .from("board_versions")
        .select("*")
        .eq("id", versionId ?? "")
        .eq("board_id", board.id)
        .maybeSingle();
      if (!v) throw new HttpError(404, "Versión no encontrada");
      // Own photos and the collage design belong to the board, not to a version: carry them to the version we move to.
      if (board.head_version_id && board.head_version_id !== v.id) {
        const { data: cur } = await admin.from("board_versions").select("layout").eq("id", board.head_version_id).maybeSingle();
        const from = cur?.layout as Layout | undefined;
        const lay = v.layout as Layout;
        const snaps = from?.snaps ?? [];
        if (JSON.stringify([lay.snaps ?? [], lay.design ?? null]) !== JSON.stringify([snaps, from?.design ?? null])) {
          lay.snaps = snaps;
          if (from?.design) lay.design = from.design;
          else delete lay.design;
          await admin.from("board_versions").update({ layout: lay }).eq("id", v.id);
        }
      }
      await admin.from("boards").update({ head_version_id: v.id }).eq("id", board.id);
      return json({ version: v });
    }

    // ---- snap: add / caption / remove one of the owner's own photos, in place on the head
    // version (no new version: they aren't ideas and don't use up the history).
    if (op === "snap" || op === "design") {
      if (!board.head_version_id) throw new HttpError(409, "El tablero aún no tiene versiones");
      const { data: v } = await admin.from("board_versions").select("*").eq("id", board.head_version_id).single();
      const row = v as VersionRow;
      if (row.status === "pending" && Date.now() - Date.parse(row.created_at) < STALE_PENDING_MS)
        throw new HttpError(409, "Espera a que termine la versión que se está generando");
      const lay = row.layout;
      if (op === "design") {
        lay.design = parseDesign(args.design, lay);
        const { data: saved, error: err } = await admin
          .from("board_versions")
          .update({ layout: lay })
          .eq("id", row.id)
          .select("*")
          .single();
        if (err) throw new Error(err.message);
        return json({ version: saved });
      }
      const snaps = (lay.snaps ??= []);
      const action = str(args.action, 10);
      const id = str(args.snap_id, 64);
      const caption = (str(args.caption, 80) ?? "").trim();
      if (action === "add") {
        const path = str(args.path, 200);
        if (!path || !new RegExp(`^${user.id}/[A-Za-z0-9_-]{6,80}\\.(jpg|png|webp)$`).test(path))
          throw new HttpError(400, "Sube la foto desde la app");
        if (snaps.length >= MAX_SNAPS) throw new HttpError(400, `Máximo ${MAX_SNAPS} fotos tuyas por tablero`);
        const url = publicStorageUrl("uploads", path);
        const traits = await checkUpload(visionUrl(url));
        if (!traits) throw new HttpError(422, "No pude ver la foto; prueba de nuevo o con otra (JPG o PNG)");
        if (!traits.appropriate) throw new HttpError(422, "Esa foto no se puede mostrar en el muro de la sala");
        snaps.push({ snap_id: crypto.randomUUID(), url, caption });
      } else if (action === "caption" || action === "remove") {
        const at = snaps.findIndex((x) => x.snap_id === id);
        if (at === -1) throw new HttpError(404, "Esa foto ya no está");
        if (action === "remove") snaps.splice(at, 1);
        else snaps[at].caption = caption;
      } else throw new HttpError(400, "args.action debe ser add, caption o remove");
      const { data: updated, error } = await admin
        .from("board_versions")
        .update({ layout: lay })
        .eq("id", row.id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return json({ version: updated });
    }

    // ---- 1. version cap
    const { count } = await admin
      .from("board_versions")
      .select("id", { count: "exact", head: true })
      .eq("board_id", board.id);
    if (op !== "lock" && (count ?? 0) >= MAX_VERSIONS) throw new HttpError(429, `Llegaste al máximo de ${MAX_VERSIONS} versiones`);

    // ---- 2. parent = from_version_id or current head
    let parent: VersionRow | null = null;
    if (op === "create") {
      if ((count ?? 0) > 0) throw new HttpError(409, "El tablero ya fue creado");
    } else {
      const parentId = body.from_version_id ?? board.head_version_id;
      if (!parentId) throw new HttpError(409, "El tablero aún no tiene versiones");
      const { data } = await admin
        .from("board_versions")
        .select("*")
        .eq("id", parentId)
        .eq("board_id", board.id)
        .maybeSingle();
      if (!data) throw new HttpError(404, "Versión de origen no encontrada");
      parent = data as VersionRow;
      if (parent.status === "pending") {
        // A worker that dies mid-way never finishes its version; after 3 minutes, close it
        // (with whatever images landed) so the board can keep iterating.
        if (Date.now() - Date.parse(parent.created_at) < STALE_PENDING_MS)
          throw new HttpError(409, "Esa versión aún se está generando");
        await admin
          .from("board_versions")
          .update({ status: "error", error: "se interrumpió la generación" })
          .eq("id", parent.id)
          .eq("status", "pending");
        parent.status = "error";
      }
    }

    // ---- pin/unpin the current version in place: no new version, no history noise
    if (op === "lock" && parent && parent.id === board.head_version_id) {
      if (typeof args.locked !== "boolean") throw new HttpError(400, "args.locked debe ser true o false");
      const lay = parent.layout;
      let hit = false;
      for (const idea of lay.ideas) {
        if (ideaIds.includes(idea.idea_id)) {
          idea.locked = args.locked;
          hit = true;
        }
      }
      if (!hit) throw new HttpError(400, "Indica qué ideas fijar");
      const { data: updated, error } = await admin
        .from("board_versions")
        .update({ layout: lay })
        .eq("id", parent.id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return json({ version: updated });
    }

    // ---- 3. copy layout + modifiers, reset `changed`
    const layout: Layout = parent ? structuredClone(parent.layout) : { ideas: [] };
    layout.ideas.forEach((i) => (i.changed = false));
    let modifiers: string[] = parent ? [...parent.modifiers] : [];
    const byId = new Map(layout.ideas.map((i) => [i.idea_id, i]));
    // Targets for per-idea ops: explicit ids (unlocked only) or every unlocked idea.
    const targets = (ids = ideaIds) =>
      (ids.length ? ids.map((id) => byId.get(id)).filter((i): i is Idea => !!i) : layout.ideas).filter(
        (i) => !i.locked,
      );

    // ---- validate op args and pre-compute anything that may fail *before* creating a version
    let label = "";
    let novaReply: string | null = null;
    let plan: Awaited<ReturnType<typeof novaPlan>> = null;
    let addSeed: IdeaSeed | null = null;
    let createSeeds: IdeaSeed[] = [];
    let copyIdeas: Idea[] | null = null;
    let copySnaps: Layout["snaps"] = [];
    let copyDesign: Design | null = null;
    const regen = new Set<Idea>();
    const research = new Set<Idea>();
    let upload: { url: string; target: Idea | null; seed: IdeaSeed | null } | null = null;

    switch (op) {
      case "create": {
        const fromId = str(args.from_board_id, 64);
        if (fromId) {
          // "Usar de base": start from another board's current version. Generated images are
          // reused as they are; someone else's own photos (uploads, "contigo") are not copied:
          // those ideas get a fresh image / photo instead.
          const { data: src } = await admin.from("boards").select("*").eq("id", fromId).maybeSingle();
          // Same visibility as RLS: your own boards, or boards shared in an event.
          if (!src?.head_version_id || (src.user_id !== user.id && !src.event_id))
            throw new HttpError(404, "No encontramos el tablero de base");
          const { data: sv } = await admin.from("board_versions").select("layout, modifiers").eq("id", src.head_version_id).single();
          const srcLayout = sv?.layout as Layout | undefined;
          const own = src.user_id === user.id;
          copyIdeas = (srcLayout?.ideas ?? []).slice(0, MAX_IDEAS).map((i) => {
            const idea: Idea = { ...structuredClone(i), idea_id: crypto.randomUUID(), locked: false, changed: true };
            if (!own && (idea.image.uploaded || idea.image.ref)) {
              idea.image = { url: null, prompt: idea.image.prompt, style: idea.image.style ?? [] };
              regen.add(idea);
            }
            if (!idea.image.url) regen.add(idea);
            if (!own && idea.photo?.source === "upload")
              idea.photo = { url: null, query: idea.photo.query, page: 1, credit: null, credit_url: null, source: null, license: null };
            if (!idea.photo?.url) research.add(idea);
            return idea;
          });
          if (!copyIdeas.length) throw new HttpError(400, "Ese tablero aún no tiene ideas");
          if (srcLayout?.design) {
            const idMap = new Map((srcLayout.ideas ?? []).map((i, k) => [i.idea_id, copyIdeas![k]?.idea_id]));
            copyDesign = {
              ...structuredClone(srcLayout.design),
              items: srcLayout.design.items
                .map((it) => ({ ...it, id: idMap.get(it.id) ?? (own ? it.id : "") }))
                .filter((it) => it.id),
            };
          }
          if (own) copySnaps = structuredClone(srcLayout?.snaps ?? []);
          modifiers = [...(sv?.modifiers ?? [])];
          label = `Desde ${src.display_name}`.slice(0, 30);
          break;
        }
        createSeeds = parseSeeds(args.ideas);
        if (createSeeds.length < 1 || createSeeds.length > MAX_IDEAS)
          throw new HttpError(400, `Necesitas entre 1 y ${MAX_IDEAS} ideas`);
        label = "Primer tablero";
        break;
      }
      case "regenerate": {
        const mod = str(args.modifier, 40);
        if (mod && !MODIFIERS[mod]) throw new HttpError(400, "Estilo no permitido");
        if (!targets().length) throw new HttpError(400, "No hay ideas sin fijar para regenerar");
        if (args.with_photo === true && !targets().some((i) => i.photo?.source === "upload"))
          throw new HttpError(400, "Primero inserta tu foto en esa idea (📷)");
        label =
          args.with_photo === true
            ? "contigo en la imagen"
            : args.with_photo === false
              ? "sin tu foto"
              : mod
                ? `regenerar · ${mod}`
                : "regenerar";
        break;
      }
      case "restyle": {
        const mod = str(args.modifier, 40);
        if (!mod || !MODIFIERS[mod]) throw new HttpError(400, "Estilo no permitido");
        if (!targets().length) throw new HttpError(400, "No hay ideas sin fijar");
        label = mod;
        break;
      }
      case "swap_photo":
        if (!targets().length) throw new HttpError(400, "No hay ideas sin fijar");
        label = targets().length > 1 ? "otras fotos" : "otra foto";
        break;
      case "edit_affirmation": {
        const text = str(args.text, 140);
        if (!text) throw new HttpError(400, "Falta el texto");
        if (targets().length !== 1 && ideaIds.length !== 1) throw new HttpError(400, "Edita una idea a la vez");
        if (!targets().length) throw new HttpError(400, "Esa idea está fijada");
        label = "frase editada";
        break;
      }
      case "lock": {
        if (typeof args.locked !== "boolean") throw new HttpError(400, "args.locked debe ser true o false");
        if (!ideaIds.some((id) => byId.has(id))) throw new HttpError(400, "Indica qué ideas fijar");
        label = args.locked ? "fijar" : "soltar";
        break;
      }
      case "add_idea": {
        if (layout.ideas.length >= MAX_IDEAS) throw new HttpError(400, `Máximo ${MAX_IDEAS} ideas por tablero`);
        const area = str(args.area, 40);
        if (!area) throw new HttpError(400, "Falta el área");
        const title = str(args.title, 80);
        const seed = await completeIdea(area, title, layout.ideas);
        const en = AREA_EN[area] ?? area;
        addSeed = seed
          ? { ...seed, area }
          : {
              area,
              title: title ?? `Mi ${area.toLowerCase()} en 2027`,
              affirmation: title ?? `Hago crecer mi ${area.toLowerCase()} cada día`,
              prompt: `An inspiring, aspirational scene about ${en}${title ? `: ${title}` : ""}`,
              query: en,
            };
        label = `+ ${area}`;
        break;
      }
      case "remove_idea": {
        const t = targets();
        if (!ideaIds.length || !t.length) throw new HttpError(400, "Indica ideas sin fijar para quitar");
        if (layout.ideas.length - t.length < 1) throw new HttpError(400, "El tablero necesita al menos una idea");
        label = t.length > 1 ? `quitar ${t.length}` : `quitar ${t[0].area}`;
        break;
      }
      case "upload": {
        // The browser uploads straight to Storage (uploads/<uid>/…); we only accept paths in
        // the caller's own folder and look at the photo before it reaches the public wall.
        const path = str(args.path, 200);
        if (!path || !new RegExp(`^${user.id}/[A-Za-z0-9_-]{6,80}\\.(jpg|png|webp)$`).test(path))
          throw new HttpError(400, "Sube la foto desde la app");
        const target = ideaIds.length ? (targets()[0] ?? null) : null;
        if (ideaIds.length && !target) throw new HttpError(400, "Esa idea está fijada");
        if (!target && layout.ideas.length >= MAX_IDEAS) throw new HttpError(400, `Máximo ${MAX_IDEAS} ideas por tablero`);
        const url = publicStorageUrl("uploads", path);
        timing.mark("pre_llm");
        const traits = await checkUpload(visionUrl(url));
        if (!traits) throw new HttpError(422, "No pude ver la foto; prueba de nuevo o con otra (JPG o PNG)");
        if (!traits.appropriate) throw new HttpError(422, "Esa foto no se puede mostrar en el muro de la sala");
        let seed: IdeaSeed | null = null;
        if (!target) {
          const area = (AREAS as readonly string[]).includes(String(args.area))
            ? String(args.area)
            : (AREAS as readonly string[]).includes(traits.area) ? traits.area : "Creatividad";
          const title = str(args.title, 80);
          const out = await completeIdea(area, title ?? `Una foto propia que muestra: ${traits.caption}`, layout.ideas);
          seed = {
            area,
            title: title ?? out?.title ?? `Mi ${area.toLowerCase()} en 2027`,
            affirmation: out?.affirmation ?? title ?? "Esto es lo que viene",
            prompt: traits.caption,
            query: traits.tags.slice(0, 3).join(" ") || (AREA_EN[area] ?? area),
          };
        }
        upload = { url, target, seed };
        label = target ? `tu foto · ${target.area}` : `+ tu foto · ${seed!.area}`;
        break;
      }
      case "nova": {
        const message = str(args.message, MAX_MESSAGE + 1);
        if (!message) throw new HttpError(400, "Escríbele algo a Nova");
        if (message.length > MAX_MESSAGE) throw new HttpError(400, "Máximo 300 caracteres");
        // Turn cap: user turns in coach_transcript (interview + every nova message) per board.
        const transcript = Array.isArray(board.coach_transcript) ? board.coach_transcript : [];
        const userTurns = transcript.filter((t: { role?: string }) => t?.role === "user").length;
        if (userTurns >= MAX_NOVA_TURNS)
          throw new HttpError(429, "Nova ya conversó harto en este tablero; sigue con los botones");
        timing.mark("pre_llm");
        plan = await novaPlan(layout.ideas, ideaIds, message, onReply ? { onReply, timing } : undefined);
        novaReply = plan?.reply ?? "Uy, no pude con eso ahora. Prueba con los estilos o los botones de cada idea.";
        await admin
          .from("boards")
          .update({
            coach_transcript: [
              ...transcript,
              { role: "user", content: message },
              { role: "assistant", content: novaReply },
            ],
          })
          .eq("id", board.id);
        const hasChanges =
          !!plan &&
          (plan.changes.length > 0 || plan.add_ideas.length > 0 || plan.remove_idea_ids.length > 0);
        if (!hasChanges) return json({ version: null, reply: novaReply });
        label = (plan!.label || "Nova").slice(0, 30);
        if (!label.toLowerCase().startsWith("nova")) label = `Nova: ${label}`.slice(0, 30);
        break;
      }
    }

    // ---- 4. insert pending version (next n) and point head to it — the wall sees it arrive
    let version: VersionRow | null = null;
    for (let attempt = 0; attempt < 3 && !version; attempt++) {
      const { data: last } = await admin
        .from("board_versions")
        .select("n")
        .eq("board_id", board.id)
        .order("n", { ascending: false })
        .limit(1)
        .maybeSingle();
      const n = (last?.n ?? 0) + 1;
      const { data, error } = await admin
        .from("board_versions")
        .insert({
          board_id: board.id,
          parent_id: parent?.id ?? null,
          n,
          op,
          label,
          modifiers,
          layout,
          status: "pending",
        })
        .select("*")
        .single();
      if (!error) version = data as VersionRow;
      else if (error.code !== "23505") throw new Error(error.message);
    }
    if (!version) throw new HttpError(409, "Otra iteración se cruzó; intenta de nuevo");
    await admin.from("boards").update({ head_version_id: version.id }).eq("id", board.id);
    timing.mark("version_pending");

    let done: VersionRow;
    let late: Work | null = null; // photos still searching when the version finishes
    try {
      // ---- 5. run only what the op touches, in parallel; never touch locked ideas
      // Photos are secondary: only `swap_photo` waits for them.
      const work = new Work(admin, board.id, version.n, op !== "swap_photo");
      work.timing = timing;
      for (const i of layout.ideas) if (i.photo?.url) work.usedPhotos.add(i.photo.url);
      // Publish each image as it lands (Realtime → board + wall) instead of all at the end.
      let progress: Promise<unknown> = Promise.resolve();
      const pendingId = version.id;
      work.onProgress = () => {
        progress = progress.then(() =>
          admin.from("board_versions").update({ layout }).eq("id", pendingId).eq("status", "pending"),
        );
      };
      const touched = new Set<Idea>();

      switch (op) {
        case "create": {
          if (copyIdeas) {
            layout.ideas = copyIdeas;
            if (copySnaps?.length) layout.snaps = copySnaps;
            if (copyDesign) layout.design = copyDesign;
            for (const i of layout.ideas) if (i.photo?.url) work.usedPhotos.add(i.photo.url);
            for (const idea of layout.ideas) {
              if (regen.has(idea)) {
                touched.add(idea);
                work.image(idea);
              }
              if (research.has(idea)) work.photo(idea, 1);
            }
            break;
          }
          layout.ideas = createSeeds.map(newIdea);
          for (const idea of layout.ideas) {
            touched.add(idea);
            work.image(idea);
            work.photo(idea, 1);
          }
          break;
        }
        case "regenerate":
        case "restyle": {
          const mod = str(args.modifier, 40);
          for (const idea of targets()) {
            if (op === "regenerate" && args.with_photo === true) {
              if (idea.photo?.source !== "upload" || !idea.photo.url) continue;
              idea.image.ref = idea.photo.url;
            }
            if (op === "regenerate" && args.with_photo === false) delete idea.image.ref;
            if (mod && !idea.image.style.includes(mod)) idea.image.style.push(mod);
            touched.add(idea);
            work.image(idea);
          }
          if (op === "restyle" && mod && !modifiers.includes(mod)) modifiers = [...modifiers, mod];
          break;
        }
        case "swap_photo":
          for (const idea of targets()) {
            touched.add(idea);
            work.photo(idea, (idea.photo.page ?? 1) + 1);
          }
          break;
        case "edit_affirmation": {
          const idea = targets()[0];
          idea.affirmation = str(args.text, 140)!;
          touched.add(idea);
          break;
        }
        case "lock":
          for (const id of ideaIds) {
            const idea = byId.get(id);
            if (!idea) continue;
            idea.locked = args.locked as boolean;
            touched.add(idea);
          }
          break;
        case "add_idea": {
          const idea = newIdea(addSeed!);
          layout.ideas.push(idea);
          touched.add(idea);
          work.image(idea);
          work.photo(idea, 1);
          break;
        }
        case "remove_idea": {
          const drop = new Set(targets().map((i) => i.idea_id));
          layout.ideas = layout.ideas.filter((i) => !drop.has(i.idea_id));
          break;
        }
        case "upload": {
          const u = upload!;
          const idea = u.target ?? newIdea(u.seed!);
          if (!u.target) layout.ideas.push(idea);
          if (u.target?.image.url && !u.target.image.uploaded) {
            // Keep the generated image; the owner's photo becomes the photo set into it.
            idea.photo = {
              url: u.url,
              query: idea.photo?.query ?? "",
              page: idea.photo?.page ?? 1,
              credit: null,
              credit_url: null,
              source: "upload",
              license: null,
            };
            if (idea.image.ref) idea.image.ref = u.url; // next generation uses the new photo
          } else {
            idea.image.url = u.url;
            idea.image.uploaded = true;
          }
          touched.add(idea);
          break;
        }
        case "nova": {
          const p = plan!;
          for (const ch of p.changes) {
            const idea = byId.get(ch.idea_id);
            if (!idea) continue; // Nova only touches pinned ideas the message names explicitly
            let regen = ch.regenerate;
            if (ch.use_owner_photo === true && idea.photo?.source === "upload" && idea.photo.url) {
              if (idea.image.ref !== idea.photo.url) regen = true;
              idea.image.ref = idea.photo.url;
            } else if (ch.use_owner_photo === false && idea.image.ref) {
              delete idea.image.ref;
              regen = true;
            }
            if (ch.prompt && ch.prompt.trim() && ch.prompt !== idea.image.prompt) {
              idea.image.prompt = ch.prompt.trim().slice(0, 400);
              regen = true;
            }
            const drop = new Set((ch.style_remove ?? []).map((x) => x.trim()));
          if (drop.size) {
            const kept = idea.image.style.filter((st) => !drop.has(st));
            if (kept.length !== idea.image.style.length) {
              idea.image.style = kept;
              regen = true;
            }
          }
          for (const s of ch.style_add ?? []) {
              const st = s.trim().slice(0, 40);
              if (st && !idea.image.style.includes(st)) {
                idea.image.style.push(st);
                regen = true;
              }
            }
            if (ch.affirmation && ch.affirmation.trim()) {
              idea.affirmation = ch.affirmation.trim().slice(0, 140);
              touched.add(idea);
            }
            if (regen) {
              touched.add(idea);
              work.image(idea);
            }
            if (ch.swap_photo) {
              touched.add(idea);
              work.photo(idea, (idea.photo.page ?? 1) + 1);
            }
          }
          const drop = new Set(p.remove_idea_ids.filter((id) => byId.get(id) && !byId.get(id)!.locked));
          if (layout.ideas.length - drop.size >= 1) layout.ideas = layout.ideas.filter((i) => !drop.has(i.idea_id));
          for (const raw of parseSeeds(p.add_ideas)) {
            if (layout.ideas.length >= MAX_IDEAS) break;
            const idea = newIdea(raw);
            layout.ideas.push(idea);
            touched.add(idea);
            work.image(idea);
            work.photo(idea, 1);
          }
          break;
        }
      }

      await work.run(timing);
      await progress;
      if (work.deferred.length) late = work;
      timing.mark("work_done");

      // ---- 6. mark changed, finish the version
      for (const idea of touched) idea.changed = true;
      const errorText = work.errors.length ? work.errors.join(" · ").slice(0, 1000) : null;
      const { data: finished, error: updErr } = await admin
        .from("board_versions")
        .update({ layout, modifiers, status: "done", error: errorText })
        .eq("id", version.id)
        .select("*")
        .single();
      if (updErr) throw new Error(updErr.message);
      done = finished as VersionRow;

    } catch (err) {
      // Never leave a version stuck in `pending`.
      await admin
        .from("board_versions")
        .update({ status: "error", error: err instanceof Error ? err.message : String(err) })
        .eq("id", version.id);
      throw err;
    }

    // ---- 6b. photos that were still searching: patch them into the finished version later
    if (late) {
      const doneId = done.id;
      const patch = (async () => {
        await Promise.allSettled(late!.deferred);
        const { data: row } = await admin.from("board_versions").select("layout").eq("id", doneId).single();
        const cur = row?.layout as Layout | undefined;
        if (!cur?.ideas) return;
        const found = new Map(layout.ideas.map((i) => [i.idea_id, i.photo]));
        let changed = false;
        for (const idea of cur.ideas) {
          const photo = found.get(idea.idea_id);
          if (late!.deferredIdeas.has(idea.idea_id) && photo?.url && photo.url !== idea.photo?.url) {
            idea.photo = photo;
            changed = true;
          }
        }
        if (changed) await admin.from("board_versions").update({ layout: cur }).eq("id", doneId);
        const t = new Timing("iterate_late");
        t.set("photos", late!.deferred.length);
        t.log();
      })().catch((e) => console.error("photo patch failed", e));
      if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(patch);
    }

    // ---- 7. respond
    timing.set("op", op);
    timing.log();
    return json(novaReply !== null ? { version: done, reply: novaReply } : { version: done });
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error("iterate failed", err);
    return json({ error: err instanceof Error ? err.message : "Error inesperado" }, 500);
  }
}
