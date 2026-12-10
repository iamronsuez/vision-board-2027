export type TickerItem = { id: string; text: string };

/** Bottom live ticker: newest iteration pinned next to "Ahora", the rest scroll as a marquee. */
export function Ticker({ items }: { items: TickerItem[] }) {
  const [latest, ...rest] = items;
  const run = (suffix: string) =>
    rest.map((it) => (
      <span key={`${it.id}-${suffix}`} className="mx-4">
        {it.text}
        <span className="ml-8 text-[#5C4B3E]">·</span>
      </span>
    ));
  return (
    <footer className="flex items-center gap-4 overflow-hidden border-t border-[#3D3128] px-7 py-3 text-[15px] text-[#C2AE9C]">
      <b className="shrink-0 font-semibold text-[var(--mostaza)]">Ahora</b>
      <span key={latest?.id ?? "empty"} className="wall-fade-in shrink-0 font-medium text-[var(--on-wall)]">
        {latest?.text ?? "Esperando el primer sueño de la sala…"}
      </span>
      {rest.length > 0 && (
        <div className="relative min-w-0 flex-1 overflow-hidden whitespace-nowrap border-l border-[#3D3128] pl-2">
          <div className="wall-marquee inline-block">
            {run("a")}
            {run("b")}
          </div>
        </div>
      )}
    </footer>
  );
}
