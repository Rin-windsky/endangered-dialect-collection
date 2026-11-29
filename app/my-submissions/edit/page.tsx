import { Suspense } from "react";
import { EditSubmissionRoute } from "@/components/submissions/EditSubmissionRoute";
import { LoadingBlock } from "@/components/ui/State";

export default function EditSubmissionPage() {
  return (
    <Suspense
      fallback={
        <div className="container detail-loading">
          <LoadingBlock label="正在加载投稿…" />
        </div>
      }
    >
      <EditSubmissionRoute />
    </Suspense>
  );
}
