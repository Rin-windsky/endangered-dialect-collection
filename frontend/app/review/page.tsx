"use client";

import { useEffect } from "react";
import { goSite } from "@/lib/route-params";
import { LoadingBlock } from "@/components/ui/State";

export default function LegacyReviewPage() {
  useEffect(() => {
    goSite("/admin");
  }, []);

  return (
    <div className="container guard-wrap">
      <LoadingBlock label="正在前往管理端" />
    </div>
  );
}
