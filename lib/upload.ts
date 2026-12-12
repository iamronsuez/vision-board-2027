"use client";
// Owner photo uploads: the browser shrinks the photo and puts it straight into the public
// `uploads` bucket under <uid>/…; the iterate function (op "upload") then checks it with
// Claude vision and places it on the board.
import { createClient } from "@/lib/supabase/client";
import { ensureSession, iterate, type BoardVersion } from "@/lib/functions";

const MAX_SIDE = 2400; // ~20 cm at 300 dpi: plenty for a 10×15 print
const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";

/** Opens the file picker. Call it synchronously from a click handler. */
export function pickImage(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACCEPT;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/** Opens the file picker allowing several photos. Call it synchronously from a click handler. */
export function pickImages(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACCEPT;
    input.multiple = true;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}

/** Re-encodes as JPEG, at most MAX_SIDE px, with the EXIF rotation applied. */
async function toJpeg(file: File): Promise<Blob> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("No pude abrir esa imagen. Prueba con una JPG o PNG.");
  }
  const s = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * s);
  canvas.height = Math.round(bmp.height * s);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
  if (!blob) throw new Error("No pude preparar la imagen");
  return blob;
}

/** Uploads a photo and returns its Storage path (`<uid>/<uuid>.jpg`). */
export async function uploadPhoto(file: File): Promise<string> {
  const [uid, blob] = await Promise.all([ensureSession(), toJpeg(file)]);
  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  const { error } = await createClient()
    .storage.from("uploads")
    .upload(path, blob, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" });
  if (error) throw new Error(`No se pudo subir la foto: ${error.message}`);
  return path;
}

/**
 * Adds the owner's own photos to the board's collage ("tus fotos", op `snap`), one at a time
 * (each is an in-place edit of the head version, so parallel calls would overwrite each other).
 * Calls `onVersion` after each one; returns how many failed and the last error.
 */
export async function addSnaps(
  boardId: string,
  files: File[],
  onProgress: (msg: string) => void,
  onVersion: (v: BoardVersion) => void,
): Promise<{ failed: number; error: string | null }> {
  let failed = 0;
  let error: string | null = null;
  for (const [k, file] of files.entries()) {
    const of = files.length > 1 ? ` ${k + 1} de ${files.length}` : "";
    try {
      onProgress(`Subiendo foto${of}…`);
      const path = await uploadPhoto(file);
      onProgress(`Revisando foto${of}…`);
      const res = await iterate({ board_id: boardId, op: "snap", args: { action: "add", path } });
      if (res?.version) onVersion(res.version);
    } catch (e) {
      failed++;
      error = e instanceof Error ? e.message : String(e);
    }
  }
  return { failed, error };
}
