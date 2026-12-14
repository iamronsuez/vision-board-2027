import Link from "next/link";

export default function EventNotFound() {
  return (
    <div className="mx-auto max-w-[520px] px-4 py-16 text-center">
      <p className="text-2xl font-semibold">No encontramos este evento</p>
      <p className="mt-2 text-ink-muted">Revisa el link o pídele uno nuevo a quien lo organiza.</p>
      <div className="mt-6 flex justify-center gap-2.5">
        <Link href="/crear" className="inline-flex h-11 items-center rounded-pill bg-accent px-5 font-semibold text-accent-on">
          Crear mi tablero
        </Link>
        <Link href="/eventos/nuevo" className="inline-flex h-11 items-center rounded-pill bg-chip px-5 font-semibold">
          Crear un evento
        </Link>
      </div>
    </div>
  );
}
