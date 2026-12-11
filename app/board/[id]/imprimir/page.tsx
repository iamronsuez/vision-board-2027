import { Suspense } from "react";
import type { Metadata } from "next";
import { PrintStudio } from "@/components/print/PrintStudio";

export const metadata: Metadata = { title: "Imprimir · Vision Board 2027" };

async function StudioLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PrintStudio boardId={id} />;
}

export default function PrintPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="min-h-screen bg-bg print:min-h-0 print:bg-white">
      <Suspense fallback={<p className="p-8 text-center text-ink-muted">Cargando…</p>}>
        <StudioLoader params={params} />
      </Suspense>
    </main>
  );
}
