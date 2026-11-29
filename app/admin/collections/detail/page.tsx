import { Suspense } from "react";
import { AdminCollectionDetailRoute } from "@/components/admin/AdminCollectionDetailRoute";
import { LoadingBlock } from "@/components/ui/State";

export default function AdminCollectionDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="container detail-loading">
          <LoadingBlock label="正在加载内容详情…" />
        </div>
      }
    >
      <AdminCollectionDetailRoute />
    </Suspense>
  );
}
