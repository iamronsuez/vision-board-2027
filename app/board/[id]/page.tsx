import { Suspense } from "react";
import { BoardView } from "@/components/board/BoardView";

async function BoardLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BoardView boardId={id} />;
}

export default function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="min-h-screen bg-bg">
      <Suspense fallback={<p className="p-8 text-center text-ink-muted">Cargando tablero…</p>}>
        <BoardLoader params={params} />
      </Suspense>
    </main>
  );
}
