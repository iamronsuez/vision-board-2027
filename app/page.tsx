import { NovaChat } from "@/components/nova/NovaChat";
import { LiveBoards } from "@/components/landing/LiveBoards";
import { SiteHeader } from "@/components/landing/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader active="me" />
      <main className="mx-auto grid w-full max-w-[1180px] gap-10 px-4 pb-16 pt-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14 lg:pt-8">
        <div className="w-full max-w-[520px] lg:mx-auto">
          <h1 className="mb-1 text-[26px] font-semibold leading-tight tracking-[-0.02em] lg:text-[28px]">
            Sueña tu 2027 con Nova
          </h1>
          <p className="mb-6 text-[15px] text-ink-muted">
            Cuéntale tus metas y conviértelas en un tablero que se itera como un diseño: cada idea se
            regenera, se fija o cambia de estilo, y cada versión queda en tu historial.
          </p>
          <NovaChat />
        </div>
        <aside className="lg:pt-1">
          <LiveBoards />
        </aside>
      </main>
    </>
  );
}
