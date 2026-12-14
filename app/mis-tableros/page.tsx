import type { Metadata } from "next";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { MyBoards } from "@/components/events/MyBoards";

export const metadata: Metadata = { title: "Mis tableros · Vision Board 2027" };

export default function MyBoardsPage() {
  return (
    <>
      <SiteHeader active="me" />
      <main className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-4 md:px-6 lg:pt-8">
        <h1 className="mb-6 text-[26px] font-semibold leading-tight tracking-[-0.02em] lg:text-[28px]">Mis tableros</h1>
        <MyBoards />
      </main>
    </>
  );
}
