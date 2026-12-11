"use client";

import Image from "next/image";
import { useState } from "react";
import { sized } from "@/lib/img";

// Hosts Vercel's optimizer may fetch (must match images.remotePatterns in next.config.ts).
const OPTIMIZABLE = new Set([
  new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://invalid.local").hostname,
  "images.unsplash.com",
  "images.pexels.com",
  "upload.wikimedia.org",
]);

export function optimizable(src: string): boolean {
  try {
    const u = new URL(src);
    return u.protocol === "https:" && OPTIMIZABLE.has(u.hostname);
  } catch {
    return false;
  }
}

/** Tiny (32 px) rendition from the same Vercel optimizer, shown blurred until the real one lands. */
const blurSrc = (src: string) => `/_next/image?url=${encodeURIComponent(src)}&w=32&q=40`;

/** Cheapest URL to read an image's aspect ratio from (the cached blur thumbnail when possible). */
export function ratioProbeSrc(src: string): string {
  return optimizable(src) ? blurSrc(src) : (sized(src, 320) ?? src);
}

type Props = {
  src: string | null | undefined;
  alt: string;
  /** CSS `sizes` so Vercel serves the right width, e.g. "(max-width: 768px) 50vw, 25vw". */
  sizes: string;
  className?: string; // applied to the <img>
  eager?: boolean;
  draggable?: boolean;
};

/**
 * Image that fills its (relative) parent: served through Vercel Image Optimization
 * (resized to the rendered width, AVIF/WebP, edge-cached) with a blurred placeholder that the
 * sharp image fades in over. Unknown hosts fall back to a plain <img>.
 */
export function VImage({ src, alt, sizes, className = "", eager = false, draggable }: Props) {
  const [loaded, setLoaded] = useState<string | null>(null);
  if (!src) return null;
  const ready = loaded === src;

  if (!optimizable(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={sized(src, 720)}
        alt={alt}
        draggable={draggable}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className={`absolute inset-0 h-full w-full object-cover ${className}`}
      />
    );
  }

  return (
    <>
      <span
        aria-hidden
        className={`absolute inset-0 scale-110 bg-cover bg-center blur-xl transition-opacity duration-500 ${
          ready ? "opacity-0" : "opacity-100"
        }`}
        style={{ backgroundImage: `url("${blurSrc(src)}")` }}
      />
      <Image
        key={src}
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        quality={70}
        loading={eager ? "eager" : "lazy"}
        draggable={draggable}
        onLoad={() => setLoaded(src)}
        className={`object-cover transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"} ${className}`}
      />
    </>
  );
}
