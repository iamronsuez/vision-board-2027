import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { LiveBoards } from "@/components/landing/LiveBoards";
import { ShareEvent } from "@/components/events/ShareEvent";
import { getEventBySlug } from "@/lib/events-server";
import { createInEventPath, eventPath, eventWallPath } from "@/lib/events";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ nuevo?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getEventBySlug((await params).slug);
  if (!event) return { title: "Evento · Vision Board 2027" };
  return {
    title: `${event.name} · Vision Board 2027`,
    description: event.description ?? `Sueña tu 2027 con Nova en ${event.name}.`,
  };
}

/** An event: what it is, a way in (create your board here), the shared boards and the wall. */
export default function EventPage(props: Props) {
  return (
    <>
      <SiteHeader active={null} />
      <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-10 px-4 pb-16 pt-4 md:px-6 lg:pt-8">
        <Suspense fallback={<div className="h-[220px] animate-pulse rounded-card bg-chip" />}>
          <EventContent {...props} />
        </Suspense>
      </main>
    </>
  );
}

async function EventContent({ params, searchParams }: Props) {
  const [{ slug }, { nuevo }] = await Promise.all([params, searchParams]);
  const event = await getEventBySlug(slug);
  if (!event) notFound();

  return (
    <>
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-[0.05em] text-accent">Evento de vision board</p>
            <h1 className="mt-1 text-[30px] font-semibold leading-tight tracking-[-0.02em] md:text-[40px]">{event.name}</h1>
            {event.description && <p className="mt-2 max-w-[600px] text-[16px] text-ink-muted">{event.description}</p>}
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link
                href={createInEventPath(event.slug)}
                className="inline-flex h-12 items-center rounded-pill bg-accent px-6 font-semibold text-accent-on hover:opacity-90"
              >
                Crear mi tablero aquí
              </Link>
              <Link
                href={eventWallPath(event.slug)}
                className="inline-flex h-12 items-center rounded-pill bg-chip px-5 font-semibold hover:bg-accent-soft hover:text-accent"
              >
                Abrir el muro en vivo
              </Link>
            </div>
            <p className="mt-3 text-sm text-ink-muted">Los tableros que crees aquí los ve todo el evento.</p>
          </div>
          <ShareEvent path={eventPath(event.slug)} highlight={nuevo === "1"} />
        </section>

        <LiveBoards
          eventId={event.id}
          title="Tableros del evento"
          wallHref={eventWallPath(event.slug)}
          limit={24}
          columns={4}
          empty="Todavía no hay tableros. Crea el primero y compártelo con el QR."
        />
    </>
  );
}
