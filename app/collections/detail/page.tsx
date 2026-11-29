import { Suspense } from "react";
import { CollectionDetailRoute } from "@/components/collections/CollectionDetailRoute";
import { LoadingBlock } from "@/components/ui/State";

export default function CollectionDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="container detail-loading">
          <LoadingBlock label="正在取出这件收藏…" />
        </div>
      }
    >
      <CollectionDetailRoute />
    </Suspense>
  );
}
