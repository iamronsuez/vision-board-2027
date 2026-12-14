"use client";
// Galería top bar: title + pill tabs (Mis tableros / Crear evento) + Google sign-in.
import Link from "next/link";
import { LAST_BOARD_KEY } from "@/lib/auth";
import { AuthButton } from "./AuthButton";

export { LAST_BOARD_KEY };

export function SiteHeader({ active }: { active: "me" | "event" | null }) {
  const tab = (on: boolean) =>
    `inline-flex h-9 items-center rounded-pill px-3 text-sm transition-colors md:px-3.5 ${
      on ? "bg-ink font-medium text-bg" : "text-ink-muted hover:text-ink"
    }`;

  return (
    <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1180px] items-center gap-2 px-4 py-3.5 md:gap-3 md:px-6">
        <Link href="/" className="min-w-0 flex-1 text-[17px] font-semibold leading-tight tracking-[-0.01em] md:text-lg">
          Vision Board 2027
        </Link>
        <nav className="flex shrink-0 gap-1.5">
          <Link href="/mis-tableros" className={tab(active === "me")} aria-current={active === "me" ? "page" : undefined}>
            Mis tableros
          </Link>
          <Link
            href="/eventos/nuevo"
            className={tab(active === "event")}
            aria-current={active === "event" ? "page" : undefined}
          >
            <span className="sm:hidden">Evento</span>
            <span className="hidden sm:inline">Crear evento</span>
          </Link>
        </nav>
        <AuthButton />
      </div>
    </header>
  );
}
