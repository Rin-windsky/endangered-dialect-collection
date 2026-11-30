"use client";

import { useEffect, useState } from "react";
import { SiteLink as Link } from "@/components/ui/SiteLink";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { cx } from "@/lib/constants";
import type { MuseumPayload } from "@/lib/types";
import { useToast } from "@/lib/providers/toast-provider";
import { htmlHref } from "@/lib/route-params";
import { RequireUser } from "@/components/layout/AuthGuard";
import { ItemCard } from "@/components/collections/ItemCard";
import { EmptyState, ErrorState, SkeletonGrid } from "@/components/ui/State";
import { Icon } from "@/components/ui/Icon";

export function MyMuseumView() {
  return (
    <RequireUser>
      <MyMuseumInner />
    </RequireUser>
  );
}

function MyMuseumInner() {
  const { toast } = useToast();
  const [data, setData] = useState<MuseumPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [switching, setSwitching] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<MuseumPayload>("/me/museum")
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "藏馆加载失败"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const isPublic = data?.isPublic ?? false;
  const items = data?.items ?? [];
  // 静态托管只把 <route>.html 精确映射到页面，分享链接需带 .html 才能在直接访问时打开藏馆页。
  const shareUrl = data && origin ? `${origin}${htmlHref("/museum/view")}?username=${encodeURIComponent(data.username)}` : "";

  const togglePublic = async () => {
    if (!data || switching) return;
    setSwitching(true);
    try {
      const result = await api.patch<{ isPublic: boolean }>("/me/museum", { isPublic: !data.isPublic });
      setData({ ...data, isPublic: result.isPublic });
      toast(result.isPublic ? "藏馆已公开，可以分享链接了" : "藏馆已设为私密", "success");
    } catch (err) {
      toast(errorMessage(err, "公开状态更新失败"), "error");
    } finally {
      setSwitching(false);
    }
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast("藏馆链接已复制", "success");
    } catch {
      toast("复制失败，请手动复制地址", "error");
    }
  };

  const remove = async (itemId: string) => {
    if (removing) return;
    setRemoving(itemId);
    try {
      await api.del(`/me/museum/${encodeURIComponent(itemId)}`);
      setData((current) =>
        current ? { ...current, items: current.items.filter((item) => item.id !== itemId) } : current,
      );
      toast("已移出私人藏馆", "success");
    } catch (err) {
      toast(errorMessage(err, "移出失败"), "error");
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="my-view museum-view">
      <div className="container">
        <header className="page-head">
          <div className="page-head-main">
            <p className="eyebrow">私人收藏</p>
            <h1 className="page-title">私人藏馆</h1>
            <p className="page-lead">把喜欢的乡音收进来。藏馆默认只属于你，也可以公开，让朋友循着链接来听。</p>
          </div>
          <div className="page-head-side">
            <span className="page-count">
              <strong className="tnum">{data ? items.length : "—"}</strong> 件收藏
            </span>
            <Link href="/collections" className="btn btn-outline btn-sm">
              去收藏馆
            </Link>
          </div>
        </header>

        {loading ? (
          <SkeletonGrid count={3} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => setAttempt((value) => value + 1)} />
        ) : data ? (
          <>
            <section className={cx("museum-visibility", isPublic && "is-public")} aria-label="藏馆公开设置">
              <span className="museum-visibility-icon" aria-hidden="true">
                <Icon name={isPublic ? "eye" : "lock"} size={18} />
              </span>
              <div className="museum-visibility-text">
                <p className="museum-visibility-title">{isPublic ? "藏馆已公开" : "藏馆未公开"}</p>
                <p className="museum-visibility-desc">
                  {isPublic
                    ? "任何拿到链接的人都能参观这座藏馆。"
                    : "只有你自己能看见这里的声音，别人无法访问。"}
                </p>
                {isPublic && shareUrl ? <p className="museum-visibility-link">{shareUrl}</p> : null}
              </div>
              <div className="museum-visibility-actions">
                {isPublic ? (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={copyLink}>
                    <Icon name="copy" size={14} />
                    复制链接
                  </button>
                ) : null}
                <button
                  type="button"
                  role="switch"
                  aria-checked={isPublic}
                  aria-label="公开藏馆"
                  className="museum-switch"
                  onClick={togglePublic}
                  disabled={switching}
                >
                  <span className="museum-switch-track" aria-hidden="true" />
                  公开
                </button>
              </div>
            </section>

            {items.length ? (
              <div className="grid-list">
                {items.map((item, index) => (
                  <div className="museum-item" key={item.id}>
                    <ItemCard item={item} index={index} />
                    <button
                      type="button"
                      className="museum-remove"
                      onClick={() => remove(item.id)}
                      disabled={removing === item.id}
                    >
                      <Icon name="trash" size={13} />
                      {removing === item.id ? "正在移出…" : "移出藏馆"}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon="book"
                title="藏馆还是空的"
                description="在收藏馆遇到想留下的声音，点「收入藏馆」，它就会出现在这里。"
                action={
                  <Link href="/collections" className="btn btn-primary btn-sm">
                    去收藏馆逛逛
                  </Link>
                }
              />
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}