import { NovaChat } from "@/components/nova/NovaChat";
import { LiveBoards } from "@/components/landing/LiveBoards";

export default function Home() {
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-6xl gap-10 px-5 pb-16 pt-8 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-16 lg:pt-14">
      <div className="flex flex-col">
        <header className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
            Santiago · 2027
          </p>
          <h1 className="font-display text-4xl leading-tight lg:text-5xl">Vision Board 2027</h1>
          <p className="mt-2 text-ink-muted">
            Cuéntale a Nova tus metas y conviértelas en un tablero que se itera como un diseño:
            cada idea se regenera, se fija o cambia de estilo, y cada versión queda en tu línea de
            tiempo.
          </p>
        </header>
        <NovaChat />
      </div>
      <div className="lg:pt-2">
        <LiveBoards />
      </div>
    </main>
  );
}
