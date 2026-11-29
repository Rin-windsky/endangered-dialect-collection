import { Suspense } from "react";
import { ReviewDetailRoute } from "@/components/review/ReviewDetailRoute";
import { LoadingBlock } from "@/components/ui/State";

export default function AdminReviewDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="container detail-loading">
          <LoadingBlock label="正在加载审核内容…" />
        </div>
      }
    >
      <ReviewDetailRoute />
    </Suspense>
  );
}
