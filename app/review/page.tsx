"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingBlock } from "@/components/ui/State";

export default function LegacyReviewPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin");
  }, [router]);

  return (
    <div className="container guard-wrap">
      <LoadingBlock label="正在前往管理端" />
    </div>
  );
}
