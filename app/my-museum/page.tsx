import type { Metadata } from "next";
import { MyMuseumView } from "@/components/museum/MyMuseumView";

export const metadata: Metadata = {
  title: "私人藏馆",
};

export default function MyMuseumPage() {
  return <MyMuseumView />;
}