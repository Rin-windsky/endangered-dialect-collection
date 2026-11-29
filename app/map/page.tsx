import { Suspense } from "react";
import type { Metadata } from "next";
import { MapView } from "@/components/map/MapView";

export const metadata: Metadata = {
  title: "方言地图",
};

export default function MapPage() {
  return (
    <Suspense>
      <MapView />
    </Suspense>
  );
}