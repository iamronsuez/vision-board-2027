import type { Metadata } from "next";
import { WallScreen } from "@/components/wall/wall-screen";

export const metadata: Metadata = {
  title: "Muro en vivo · Vision Board 2027",
};

export default function WallPage() {
  return <WallScreen />;
}
