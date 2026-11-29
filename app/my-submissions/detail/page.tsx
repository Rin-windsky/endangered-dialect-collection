import { Suspense } from "react";
import { MySubmissionDetailRoute } from "@/components/submissions/MySubmissionDetailRoute";
import { LoadingBlock } from "@/components/ui/State";

export default function MySubmissionDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="container detail-loading">
          <LoadingBlock label="正在加载投稿…" />
        </div>
      }
    >
      <MySubmissionDetailRoute />
    </Suspense>
  );
}
