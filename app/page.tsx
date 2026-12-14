import Link from "next/link";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { LiveBoards } from "@/components/landing/LiveBoards";
import { MyBoards } from "@/components/events/MyBoards";

const STEPS = [
  {
    n: "1",
    title: "Conversa con Nova",
    body: "Elige las áreas de tu vida que quieres soñar y Nova te propone una idea y una frase para cada una.",
  },
  {
    n: "2",
    title: "Itera tu tablero",
    body: "Regenera, cambia el estilo, sube tus fotos o pídele cambios a Nova. Cada versión queda en tu historial.",
  },
  {
    n: "3",
    title: "Compártelo en un evento",
    body: "Crea un evento para tu equipo, curso o familia: todos sueñan juntos en un mismo muro en vivo.",
  },
];

export default function Home() {
  return (
    <>
      <SiteHeader active={null} />
      <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-14 px-4 pb-20 pt-6 md:px-6 lg:pt-12">
        <section className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-14">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-[0.05em] text-accent">Vision Board 2027</p>
            <h1 className="mt-2 text-[38px] font-semibold leading-[1.05] tracking-[-0.03em] md:text-[56px]">
              Sueña tu 2027 y conviértelo en un tablero que se itera.
            </h1>
            <p className="mt-4 max-w-[560px] text-[17px] leading-[26px] text-ink-muted">
              Cuéntale tus metas a Nova y en un minuto tienes un vision board con imágenes y frases. Afínalo como
              un diseño, imprímelo, o crea un evento para soñar en grupo.
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <Link
                href="/crear"
                className="inline-flex h-12 items-center rounded-pill bg-accent px-6 font-semibold text-accent-on hover:opacity-90"
              >
                Crear mi tablero
              </Link>
              <Link
                href="/eventos/nuevo"
                className="inline-flex h-12 items-center rounded-pill bg-chip px-5 font-semibold hover:bg-accent-soft hover:text-accent"
              >
                Crear un evento
              </Link>
            </div>
            <p className="mt-3 text-sm text-ink-muted">
              Sin registro para empezar. Tu tablero es privado hasta que lo creas dentro de un evento.
            </p>
          </div>
          <LiveBoards title="Así se sueña 2027" limit={4} />
        </section>

        <MyBoards compact />

        <section aria-labelledby="como-funciona" className="flex flex-col gap-4">
          <h2 id="como-funciona" className="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">
            Cómo funciona
          </h2>
          <ol className="grid gap-3 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-card bg-surface-soft p-5">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-on">
                  {s.n}
                </span>
                <p className="mt-3 text-[17px] font-semibold">{s.title}</p>
                <p className="mt-1 text-[15px] text-ink-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col items-start gap-4 rounded-card bg-accent-soft p-6 md:flex-row md:items-center md:justify-between md:p-8">
          <div>
            <p className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">¿Organizas algo?</p>
            <p className="mt-1 max-w-[560px] text-[15px] text-ink-muted">
              Un offsite, una clase, un cumpleaños, fin de año en familia. Crea un evento, proyecta el muro y que
              cada persona escanee el QR para sumar su tablero.
            </p>
          </div>
          <Link
            href="/eventos/nuevo"
            className="inline-flex h-12 shrink-0 items-center rounded-pill bg-accent px-6 font-semibold text-accent-on hover:opacity-90"
          >
            Crear un evento
          </Link>
        </section>
      </main>
    </>
  );
}
