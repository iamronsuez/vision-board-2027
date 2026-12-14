"use client";
// Create an event (Google accounts only) and land on its page with the link + QR to share.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { signInWithGoogle } from "@/lib/auth";
import { useUser } from "@/lib/use-user";
import { eventPath, slugify } from "@/lib/events";

export function CreateEventForm() {
  const router = useRouter();
  const { user, ready, isGoogle } = useUser();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready) return <div className="h-40 animate-pulse rounded-card bg-chip" />;

  if (!isGoogle) {
    return (
      <div className="rounded-card bg-surface-soft p-6">
        <p className="text-[15px] text-ink">
          Para crear un evento entra con tu cuenta de Google: así el evento queda a tu nombre y lo
          puedes abrir desde cualquier dispositivo.
        </p>
        <p className="mt-2 text-sm text-ink-muted">Quienes participen no necesitan cuenta: entran con el link o el QR.</p>
        <button
          type="button"
          onClick={() => void signInWithGoogle("/eventos/nuevo")}
          className="mt-5 inline-flex h-11 items-center rounded-pill bg-accent px-5 font-semibold text-accent-on hover:opacity-90"
        >
          Entrar con Google
        </button>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n || busy || !user) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    // The slug carries a random suffix; retry on the (unlikely) clash.
    for (let attempt = 0; attempt < 3; attempt++) {
      const slug = slugify(n);
      const { error: err } = await supabase.from("events").insert({
        slug,
        name: n.slice(0, 80),
        description: description.trim().slice(0, 280) || null,
        owner_id: user.id,
      });
      if (!err) {
        router.push(`${eventPath(slug)}?nuevo=1`);
        return;
      }
      if (err.code !== "23505") {
        setError(err.message);
        break;
      }
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Nombre del evento</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          required
          autoFocus
          placeholder="Offsite del equipo 2027"
          className="h-12 rounded-pill border border-line bg-bg px-4 text-[16px] outline-none focus:border-accent"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">
          Descripción <span className="font-normal text-ink-muted">(opcional)</span>
        </span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={280}
          rows={3}
          placeholder="Qué celebramos y qué queremos soñar juntos"
          className="rounded-[18px] border border-line bg-bg px-4 py-3 text-[16px] outline-none focus:border-accent"
        />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={busy || !name.trim()}
        className="inline-flex h-12 items-center justify-center rounded-pill bg-accent px-6 font-semibold text-accent-on transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Creando…" : "Crear evento"}
      </button>
    </form>
  );
}
