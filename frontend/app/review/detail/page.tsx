"use client";

import { Suspense, useEffect } from "react";
import { goSite, useRouteParam } from "@/lib/route-params";
import { LoadingBlock } from "@/components/ui/State";

function LegacyRedirect() {
  const id = useRouteParam("id");

  useEffect(() => {
    goSite(`/admin/review/detail?id=${encodeURIComponent(id)}`);
  }, [id]);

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
