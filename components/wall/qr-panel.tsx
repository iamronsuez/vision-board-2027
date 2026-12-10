"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

/** Fixed QR panel pointing at the app's home (NEXT_PUBLIC_SITE_URL or current origin). */
export function QrPanel() {
  const [url, setUrl] = useState<string | null>(process.env.NEXT_PUBLIC_SITE_URL ?? null);
  useEffect(() => {
    if (!url) setUrl(window.location.origin);
  }, [url]);

  return (
    <aside className="self-start rounded-[22px] bg-[var(--cordillera-soft)] p-5 text-center text-[#16110D]">
      <div className="mx-auto mb-3 grid h-[200px] w-[200px] place-items-center rounded-[6px] bg-white p-3">
        {url && <QRCodeSVG value={url} size={176} bgColor="#FFFFFF" fgColor="#16110D" level="M" />}
      </div>
      <b className="block font-display text-lg font-semibold leading-6">Escanea y cuéntale tu meta a Nova</b>
      <small className="mt-1 block text-sm leading-5">Itéralo hasta que se parezca a tu 2027</small>
      {url && <small className="mt-2 block truncate text-xs text-[var(--cordillera)]">{url.replace(/^https?:\/\//, "")}</small>}
    </aside>
  );
}
