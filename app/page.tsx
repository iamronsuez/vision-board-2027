import Link from "next/link";
import { NovaChat } from "@/components/nova/NovaChat";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-5 pb-16 pt-8">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">Santiago · 2027</p>
        <h1 className="font-display text-4xl leading-tight">Vision Board 2027</h1>
        <p className="mt-1 text-ink-muted">Un tablero de sueños que se itera como un diseño.</p>
      </header>
      <NovaChat />
      <footer className="mt-auto pt-10 text-center text-xs text-ink-muted">
        <Link href="/wall" className="text-cordillera">
          Ver el muro en vivo
        </Link>
      </footer>
    </main>
  );
}
