"use client";
// Galería top bar: title + pill tabs (Mi tablero / Muro de la sala).
import Link from "next/link";
import { useEffect, useState } from "react";

export const LAST_BOARD_KEY = "vb:lastBoard";

export function SiteHeader({ active }: { active: "me" | "wall" | null }) {
  const [mine, setMine] = useState("/");
  useEffect(() => {
    try {
      const id = localStorage.getItem(LAST_BOARD_KEY);
      if (id) setMine(`/board/${id}`);
    } catch {
      /* private mode */
    }
  }, []);

  const tab = (on: boolean) =>
    `inline-flex h-9 items-center rounded-pill px-3.5 text-sm transition-colors ${
      on ? "bg-ink font-medium text-bg" : "text-ink-muted hover:text-ink"
    }`;

  return (
    <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1180px] items-center gap-3 px-4 py-3.5 md:px-6">
        <Link href="/" className="flex-1 text-[17px] font-semibold leading-tight tracking-[-0.01em] md:text-lg">
          Vision Board 2027 · Santiago
        </Link>
        <nav className="flex shrink-0 gap-1.5">
          <Link href={mine} className={tab(active === "me")} aria-current={active === "me" ? "page" : undefined}>
            Mi tablero
          </Link>
          <Link href="/wall" className={tab(active === "wall")}>
            Muro de la sala
          </Link>
        </nav>
      </div>
    </header>
  );
}
