export type TickerItem = { id: string; text: string };

/** Bottom live ticker on the cork: newest iteration pinned next to "Ahora", the rest scroll as a marquee. */
export function Ticker({ items }: { items: TickerItem[] }) {
  const [latest, ...rest] = items;
  const run = (suffix: string) =>
    rest.map((it) => (
      <span key={`${it.id}-${suffix}`} className="mx-4">
        {it.text}
        <span className="ml-8 text-[rgba(42,30,22,.35)]">·</span>
      </span>
    ));
  return (
    <footer className="flex items-center gap-4 overflow-hidden border-t border-[rgba(0,0,0,.15)] bg-[rgba(255,255,255,.18)] px-8 py-3 text-[16px] text-[#2A1E16]">
      <b className="shrink-0 font-semibold text-[#8A2E1A]">Ahora</b>
      <span key={latest?.id ?? "empty"} className="wall-fade-in shrink-0 font-semibold">
        {latest?.text ?? "Esperando el primer sueño de la sala…"}
      </span>
      {rest.length > 0 && (
        <div className="relative min-w-0 flex-1 overflow-hidden whitespace-nowrap border-l border-[rgba(0,0,0,.15)] pl-2 text-[rgba(42,30,22,.8)]">
          <div className="wall-marquee inline-block">
            {run("a")}
            {run("b")}
          </div>
        </div>
      )}
    </footer>
  );
}
