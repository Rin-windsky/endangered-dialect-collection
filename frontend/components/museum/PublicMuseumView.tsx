"use client";

import { useEffect, useState } from "react";
import { SiteLink as Link } from "@/components/ui/SiteLink";
import { api } from "@/lib/api/client";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type { MuseumPayload } from "@/lib/types";
import { ItemCard } from "@/components/collections/ItemCard";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/ui/State";

export function PublicMuseumView({ username }: { username: string }) {
  const [data, setData] = useState<MuseumPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setBlocked(false);
    setError(null);
    api
      .get<MuseumPayload>(`/museums/${encodeURIComponent(username)}`)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        if (isApiError(err) && (err.status === 404 || err.code === "MUSEUM_PRIVATE")) {
          setBlocked(true);
        } else {
          setError(errorMessage(err, "藏馆加载失败"));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [username, attempt]);

  return (
    <div className="my-view museum-view">
      <div className="container">
        {loading ? (
          <div className="guard-wrap">
            <LoadingBlock label="正在打开藏馆" lines={2} />
          </div>
        ) : blocked ? (
          <div className="museum-state">
            <EmptyState
              icon="lock"
              title="这座藏馆尚未公开"
              description="馆主把它设为仅自己可见，或链接已经失效。"
              action={
                <Link href="/collections" className="btn btn-outline btn-sm">
                  去收藏馆听听
                </Link>
              }
            />
          </div>
        ) : error || !data ? (
          <div className="museum-state">
            <ErrorState
              description={error ?? "藏馆加载失败"}
              onRetry={() => setAttempt((value) => value + 1)}
            />
          </div>
        ) : (
          <>
            <header className="page-head">
              <div className="page-head-main">
                <p className="eyebrow">公开藏馆</p>
                <h1 className="page-title">{data.displayName}的藏馆</h1>
                <p className="page-lead">
                  这里收着 {data.items.length} 段被认真留下的乡音。听见熟悉的，不妨也回一段。
                </p>
              </div>
              <div className="page-head-side">
                <span className="page-count">
                  <strong className="tnum">{data.items.length}</strong> 件收藏
                </span>
                <Link href="/collections" className="btn btn-outline btn-sm">
                  去收藏馆
                </Link>
              </div>
            </header>

            {data.items.length ? (
              <div className="grid-list">
                {data.items.map((item, index) => (
                  <ItemCard key={item.id} item={item} index={index} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon="book"
                title="这座藏馆还空着"
                description="馆主还没有收入任何公开的声音。"
                action={
                  <Link href="/collections" className="btn btn-outline btn-sm">
                    去收藏馆听听
                  </Link>
                }
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}