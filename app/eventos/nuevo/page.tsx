import type { Metadata } from "next";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { CreateEventForm } from "@/components/events/CreateEventForm";

export const metadata: Metadata = { title: "Crear evento · Vision Board 2027" };

export default function NewEventPage() {
  return (
    <>
      <SiteHeader active="event" />
      <main className="mx-auto w-full max-w-[520px] px-4 pb-16 pt-4 md:px-6 lg:pt-8">
        <h1 className="mb-1 text-[26px] font-semibold leading-tight tracking-[-0.02em] lg:text-[28px]">
          Crea un evento de vision board
        </h1>
        <p className="mb-6 text-[15px] text-ink-muted">
          Tendrás un link y un QR para invitar. Cada persona crea su tablero con Nova y todos aparecen juntos en
          el muro en vivo del evento.
        </p>
        <CreateEventForm />
      </main>
    </>
  );
}
