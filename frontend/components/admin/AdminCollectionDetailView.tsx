"use client";

import { useCallback, useEffect, useState } from "react";
import { SiteLink as Link } from "@/components/ui/SiteLink";
import { api } from "@/lib/api/client";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type { ReviewDetail } from "@/lib/types";
import { SubmissionDetailView } from "@/components/submissions/SubmissionDetailView";
import { AdminCollectionActions } from "./AdminCollectionActions";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/ui/State";

export function AdminCollectionDetailView({ id }: { id: string }) {
  const [data, setData] = useState<ReviewDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    api
      .get<ReviewDetail>(`/review/submissions/${encodeURIComponent(id)}`)
      .then(setData)
      .catch((err) => {
        if (isApiError(err) && (err.status === 404 || err.code === "NOT_FOUND")) setNotFound(true);
        else setError(errorMessage(err, "内容详情加载失败"));
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    load();
  }, [load, attempt]);

  if (loading) {
    return (
      <div className="detail-loading">
        <LoadingBlock label="正在打开馆藏内容" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="detail-state">
        <EmptyState
          icon="archive"
          title="找不到这条内容"
          description="它可能已被删除，或链接不正确。"
          action={
            <Link href="/admin/collections" className="btn btn-primary btn-sm">
              返回内容库
            </Link>
          }
        />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="detail-state">
        <ErrorState description={error ?? "内容详情加载失败"} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  return (
    <SubmissionDetailView
      data={data}
      mode="review"
      eyebrow="管理端 · 馆藏详情"
      backHref="/admin/collections"
      backLabel="返回内容库"
      note="管理端视图：以下为完整投稿内容与审核记录。"
      actions={
        <AdminCollectionActions
          itemId={data.id}
          status={data.status}
          title={data.title}
          featured={data.featured}
          onUpdated={load}
        />
      }
    />
  );
}