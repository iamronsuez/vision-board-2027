"use client";

import { useState } from "react";
import { AREAS, type IdeaSeed } from "@/lib/board";
import { seedFromLine } from "./defaults";

type Row = { area: string; text: string };

export function ManualForm({
  busy,
  error,
  onBack,
  onSubmit,
}: {
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onSubmit: (displayName: string, seeds: IdeaSeed[]) => void;
}) {
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Row[]>([
    { area: "Salud", text: "" },
    { area: "Viajes", text: "" },
    { area: "Carrera", text: "" },
  ]);

  const filled = rows.filter((r) => r.text.trim());
  const valid = name.trim() && filled.length >= 3;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSubmit(name, filled.map((r) => seedFromLine(r.area, r.text)));
      }}
    >
      <h2 className="font-display text-2xl">Escribe tus ideas</h2>
      <label className="flex flex-col gap-1 text-sm text-ink-muted">
        Tu nombre
        <input
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className="h-10 rounded-vb-md border border-line bg-surface-raised px-3 text-base text-ink"
        />
      </label>

      <p className="text-sm text-ink-muted">Una idea por línea, de 3 a 8. Escríbela en presente.</p>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <select
            value={r.area}
            onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, area: e.target.value } : x)))}
            className="h-10 w-32 shrink-0 rounded-vb-md border border-line bg-surface-raised px-2 text-sm text-ink"
          >
            {AREAS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <input
            value={r.text}
            maxLength={120}
            placeholder="Cruzo la meta de mi primera maratón"
            onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
            className="h-10 min-w-0 flex-1 rounded-vb-md border border-line bg-surface-raised px-3 text-ink"
          />
        </div>
      ))}
      {rows.length < 8 && (
        <button
          type="button"
          onClick={() => setRows((p) => [...p, { area: AREAS[p.length % AREAS.length], text: "" }])}
          className="self-start rounded-pill border border-line px-4 py-1.5 text-sm"
        >
          + Otra idea
        </button>
      )}

      <button
        disabled={!valid || busy}
        className="h-11 rounded-pill bg-terracota px-5 font-semibold text-terracota-on disabled:opacity-40"
      >
        {busy ? "Creando tu tablero…" : "Crear mi tablero"}
      </button>
      {error && <p className="text-sm text-terracota">{error}</p>}
      <button type="button" onClick={onBack} className="self-start text-sm text-cordillera">
        Volver con Nova
      </button>
    </form>
  );
}
