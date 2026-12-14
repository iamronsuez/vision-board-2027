"use client";
// Link + QR to invite people into an event.
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export function ShareEvent({ path, highlight = false }: { path: string; highlight?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => setUrl(`${window.location.origin}${path}`), [path]);

  return (
    <div className={`flex items-center gap-4 rounded-card p-4 ${highlight ? "bg-accent-soft" : "bg-surface-soft"}`}>
      <div className="shrink-0 rounded-[12px] bg-white p-2">
        {url ? <QRCodeSVG value={url} size={96} level="M" /> : <div className="h-24 w-24" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{highlight ? "¡Listo! Comparte este link" : "Invita con este link o el QR"}</p>
        <p className="mt-0.5 truncate text-sm text-ink-muted">{url?.replace(/^https?:\/\//, "")}</p>
        <button
          type="button"
          disabled={!url}
          onClick={async () => {
            if (!url) return;
            try {
              if (navigator.share && /Mobi/i.test(navigator.userAgent)) await navigator.share({ url });
              else {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }
            } catch {
              /* share sheet dismissed */
            }
          }}
          className="mt-2 inline-flex h-9 items-center rounded-pill bg-ink px-4 text-sm font-semibold text-bg"
        >
          {copied ? "Copiado" : "Copiar link"}
        </button>
      </div>
    </div>
  );
}
