import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NovaChat } from "@/components/nova/NovaChat";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { getEventBySlug } from "@/lib/events-server";
import { eventPath } from "@/lib/events";

export const metadata: Metadata = { title: "Crea tu tablero · Vision Board 2027" };

type Props = { searchParams: Promise<{ evento?: string }> };

/** Nova's interview. With ?evento=<slug> the board is made inside that event (shared on its wall). */
export default function CreatePage(props: Props) {
  return (
    <>
      <SiteHeader active={null} />
      <main className="mx-auto w-full max-w-[520px] px-4 pb-16 pt-4 md:px-6 lg:pt-8">
        <Suspense fallback={<div className="h-[320px] animate-pulse rounded-card bg-chip" />}>
          <Create {...props} />
        </Suspense>
      </main>
    </>
  );
}

async function Create({ searchParams }: Props) {
  const { evento } = await searchParams;
  const event = evento ? await getEventBySlug(evento) : null;

  return (
    <>
      {event ? (
        <Link
          href={eventPath(event.slug)}
          className="mb-3 inline-flex max-w-full items-center gap-1.5 truncate rounded-pill bg-accent-soft px-3 py-1 text-sm font-semibold text-accent"
        >
          {event.name}
        </Link>
      ) : null}
      <h1 className="mb-1 text-[26px] font-semibold leading-tight tracking-[-0.02em] lg:text-[28px]">
        Sueña tu 2027 con Nova
      </h1>
      <p className="mb-6 text-[15px] text-ink-muted">
        {event
          ? "Cuéntale tus metas y conviértelas en un tablero. Se compartirá en el muro del evento."
          : "Cuéntale tus metas y conviértelas en un tablero. Será privado: solo tú lo ves."}
      </p>
      <NovaChat eventId={event?.id ?? null} />
    </>
  );
}
