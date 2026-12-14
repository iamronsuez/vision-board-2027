import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { WallScreen } from "@/components/wall/wall-screen";
import { getEventBySlug } from "@/lib/events-server";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getEventBySlug((await params).slug);
  return { title: event ? `Muro · ${event.name}` : "Muro en vivo · Vision Board 2027" };
}

async function EventWall({ params }: Props) {
  const event = await getEventBySlug((await params).slug);
  if (!event) notFound();
  return <WallScreen event={{ id: event.id, slug: event.slug, name: event.name }} />;
}

export default function EventWallPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-[#B98A5E]" />}>
      <EventWall params={params} />
    </Suspense>
  );
}
