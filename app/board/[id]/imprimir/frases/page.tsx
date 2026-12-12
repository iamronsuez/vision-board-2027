import { Suspense } from "react";
import type { Metadata } from "next";
import { CutoutStudio } from "@/components/print/CutoutStudio";
import { cutoutFontVars } from "@/lib/print/cutout-fonts";

export const metadata: Metadata = { title: "Frases recortadas · Vision Board 2027" };

async function StudioLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CutoutStudio boardId={id} />;
}

export default function CutoutPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className={`min-h-screen bg-bg print:min-h-0 print:bg-white ${cutoutFontVars}`}>
      <Suspense fallback={<p className="p-8 text-center text-ink-muted">Cargando…</p>}>
        <StudioLoader params={params} />
      </Suspense>
    </main>
  );
}
