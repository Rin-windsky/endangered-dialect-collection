import { Suspense } from "react";
import type { Metadata } from "next";
import { PublicMuseumRoute } from "@/components/museum/PublicMuseumRoute";
import { LoadingBlock } from "@/components/ui/State";

export const metadata: Metadata = {
  title: "公开藏馆",
};

export default function PublicMuseumPage() {
  return (
    <Suspense
      fallback={
        <div className="container guard-wrap">
          <LoadingBlock label="正在打开藏馆" />
        </div>
      }
    >
      <PublicMuseumRoute />
    </Suspense>
  );
}
