"use client";

import { useState } from "react";
import { AREAS, MAX_IDEAS, type IdeaSeed } from "@/lib/board";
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
      <h2 className="text-2xl font-semibold tracking-[-0.02em]">Escribe tus ideas</h2>
      <label className="flex flex-col gap-1 text-sm text-ink-muted">
        Tu nombre
        <input
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className="h-10 rounded-[14px] border border-line bg-bg px-3 text-base text-ink"
        />
      </label>

      <p className="text-sm text-ink-muted">Una idea por línea, de 3 a {MAX_IDEAS}. Escríbela en presente.</p>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <select
            value={r.area}
            onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, area: e.target.value } : x)))}
            className="h-10 w-32 shrink-0 rounded-[14px] border border-line bg-bg px-2 text-sm text-ink"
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
            className="h-10 min-w-0 flex-1 rounded-[14px] border border-line bg-bg px-3 text-ink"
          />
        </div>
      ))}
      {rows.length < MAX_IDEAS && (
        <button
          type="button"
          onClick={() => setRows((p) => [...p, { area: AREAS[p.length % AREAS.length], text: "" }])}
          className="self-start rounded-pill bg-chip px-4 py-1.5 text-sm font-medium"
        >
          + Otra idea
        </button>
      )}

      <button
        disabled={!valid || busy}
        className="h-11 self-start rounded-pill bg-accent px-5 font-semibold text-accent-on disabled:opacity-40"
      >
        {busy ? "Creando tu tablero…" : "Crear mi tablero"}
      </button>
      {error && <p className="text-sm text-accent">{error}</p>}
      <button type="button" onClick={onBack} className="self-start text-sm font-medium text-ink-muted hover:text-ink">
        Volver con Nova
      </button>
    </form>
  );
}
