"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useRouteParam } from "@/lib/route-params";
import { LoadingBlock } from "@/components/ui/State";

function LegacyRedirect() {
  const router = useRouter();
  const id = useRouteParam("id");

  useEffect(() => {
    router.replace(`/admin/review/detail?id=${encodeURIComponent(id)}`);
  }, [router, id]);

  return (
    <div className="container guard-wrap">
      <LoadingBlock label="正在前往管理端" />
    </div>
  );
}

export default function LegacyReviewDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="container guard-wrap">
          <LoadingBlock label="正在前往管理端" />
        </div>
      }
    >
      <LegacyRedirect />
    </Suspense>
  );
}
