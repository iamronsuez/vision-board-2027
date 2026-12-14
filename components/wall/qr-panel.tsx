"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

/** Fixed QR panel pointing at the event's page (on NEXT_PUBLIC_SITE_URL or the current origin). Light card pinned on the cork. */
export function QrPanel({ path = "" }: { path?: string }) {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const [url, setUrl] = useState<string | null>(site ? `${site.replace(/\/$/, "")}${path}` : null);
  useEffect(() => {
    if (!url) setUrl(`${window.location.origin}${path}`);
  }, [url, path]);

  return (
    <aside
      className="relative self-start rounded-[20px] bg-[#FFFFFF] p-6 text-center text-[#221A14]"
      style={{ boxShadow: "0 12px 26px rgba(0,0,0,.28)" }}
    >
      <span
        aria-hidden
        className="absolute left-1/2 top-[-11px] h-[22px] w-[22px] -translate-x-1/2 rounded-full"
        style={{
          background: "radial-gradient(circle at 35% 32%, #F6B4A3 0 18%, #E2765C 42%, #B9543C 100%)",
          boxShadow: "0 3px 4px rgba(0,0,0,.4)",
        }}
      />
      <div className="mx-auto mb-4 grid h-[220px] w-[220px] place-items-center rounded-[12px] bg-[#FAF7F4] p-3">
        {url && <QRCodeSVG value={url} size={196} bgColor="#FAF7F4" fgColor="#221A14" level="M" />}
      </div>
      <b className="block font-hand text-[32px] leading-[32px]">Escanea y cuéntale tus ideas a Nova</b>
      <small className="mt-2 block text-[15px] leading-5 text-[#6B5747]">Itéralas hasta que se parezcan a tu 2027</small>
      {url && (
        <small className="mt-3 inline-block max-w-full truncate rounded-full bg-[#FCEDE8] px-3 py-1 text-[13px] font-medium text-[#B9543C]">
          {url.replace(/^https?:\/\//, "")}
        </small>
      )}
    </aside>
  );
}
