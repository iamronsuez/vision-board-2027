// Serve images at the size they're shown. Generated images are 1024px JPEGs (~600 KB);
// Supabase Storage image transforms bring a 480px copy down to ~25 KB.
const STORAGE_PUBLIC = "/storage/v1/object/public/";
const STORAGE_RENDER = "/storage/v1/render/image/public/";

export function sized(url: string | null | undefined, width: number): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (u.pathname.includes(STORAGE_PUBLIC)) {
      u.pathname = u.pathname.replace(STORAGE_PUBLIC, STORAGE_RENDER);
      u.searchParams.set("width", String(width));
      // Without resize=contain, a width-only render keeps the full height and cuts a
      // centre strip (738×1600 at width=160 → 160×1600) instead of scaling the image.
      u.searchParams.set("resize", "contain");
      u.searchParams.set("quality", "72");
      return u.toString();
    }
    if (u.hostname === "images.unsplash.com") {
      u.searchParams.set("w", String(width));
      u.searchParams.set("q", "72");
      u.searchParams.set("auto", "format");
      return u.toString();
    }
  } catch {
    // not a URL we can rewrite
  }
  return url;
}
