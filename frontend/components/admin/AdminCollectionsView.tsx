"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SiteLink as Link } from "@/components/ui/SiteLink";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import type {
  AdminCollectionListItem,
  ItemStatus,
  LanguageOption,
  Paginated,
  RegionOption,
} from "@/lib/types";
import {
  CONTENT_TYPE_LABEL,
  CONTENT_TYPES,
  PAGE_LIMIT,
  STATUS_LABEL,
  cx,
  formatDateTime,
} from "@/lib/constants";
import { useToast } from "@/lib/providers/toast-provider";
import { EmptyState, ErrorState, SkeletonGrid } from "@/components/ui/State";
import { Pagination } from "@/components/ui/Pagination";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Icon } from "@/components/ui/Icon";
import { ReasonDialog } from "@/components/ui/Modal";

type StatusTab = ItemStatus | "all";

const STATUS_TABS: { key: StatusTab; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "pending", label: STATUS_LABEL.pending },
  { key: "needs_changes", label: STATUS_LABEL.needs_changes },
  { key: "published", label: STATUS_LABEL.published },
  { key: "withdrawn", label: STATUS_LABEL.withdrawn },
];

const SORT_OPTIONS = [
  { value: "updated", label: "最近更新" },
  { value: "created", label: "最新提交" },
  { value: "oldest", label: "最早提交" },
];

export function AdminCollectionsView() {
  const { toast } = useToast();
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusTab>("all");
  const [type, setType] = useState("");
  const [languageId, setLanguageId] = useState("");
  const [regionId, setRegionId] = useState("");
  const [featured, setFeatured] = useState("");
  const [sort, setSort] = useState("updated");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<Paginated<AdminCollectionListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [languages, setLanguages] = useState<LanguageOption[]>([]);
  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unpublishTarget, setUnpublishTarget] = useState<AdminCollectionListItem | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<LanguageOption[]>("/languages?scope=all"),
      api.get<RegionOption[]>("/regions?scope=all"),
    ])
      .then(([languageOptions, regionOptions]) => {
        setLanguages(languageOptions);
        setRegions(regionOptions);
      })
      .catch(() => {
        // 选项加载失败不阻塞内容列表
      });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      status,
      sort,
      page: String(page),
      limit: String(PAGE_LIMIT),
    });
    if (q) params.set("q", q);
    if (type) params.set("type", type);
    if (languageId) params.set("languageId", languageId);
    if (regionId) params.set("regionId", regionId);
    if (featured) params.set("featured", featured);

    api
      .get<Paginated<AdminCollectionListItem>>(`/admin/collections?${params.toString()}`)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "内容库加载失败"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q, status, type, languageId, regionId, featured, sort, page, attempt]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setQ(qInput.trim());
    setPage(1);
  };

  const resetFilters = () => {
    setQInput("");
    setQ("");
    setStatus("all");
    setType("");
    setLanguageId("");
    setRegionId("");
    setFeatured("");
    setSort("updated");
    setPage(1);
  };

  const hasFilters = Boolean(q || status !== "all" || type || languageId || regionId || featured);

  const toggleFeatured = async (item: AdminCollectionListItem) => {
    setBusyId(item.id);
    try {
      const next = !item.featured;
      await api.patch(`/admin/collections/${item.id}/featured`, { featured: next });
      setData((current) =>
        current
          ? {
              ...current,
              items: current.items.map((entry) =>
                entry.id === item.id ? { ...entry, featured: next } : entry,
              ),
            }
          : current,
      );
      toast(next ? "已设为精选，首页将优先展示" : "已取消精选", "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusyId(null);
    }
  };

  const confirmUnpublish = async (reason: string) => {
    if (!unpublishTarget) return;
    setBusyId(unpublishTarget.id);
    try {
      await api.post(`/admin/collections/${unpublishTarget.id}/unpublish`, { reason });
      toast("已下架，公开媒体已移除", "success");
      setUnpublishTarget(null);
      setAttempt((value) => value + 1);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-page">
      <header className="page-head admin-page-head">
        <div className="page-head-main">
          <p className="eyebrow">管理端 · 内容库</p>
          <h1 className="page-title">馆藏的每一件</h1>
          <p className="page-lead">
            在这里检索全部投稿，调整精选、下架已发布内容。下架会移除公开媒体，私有原件仍会留存。
          </p>
        </div>
        <div className="admin-head-actions">
          <span className="admin-head-note">共 {data?.total ?? "·"} 条</span>
        </div>
      </header>

      <div className="admin-filter-bar">
        <div className="tabs" role="tablist" aria-label="按状态筛选内容">
          {STATUS_TABS.map((entry) => (
            <button
              key={entry.key}
              type="button"
              role="tab"
              aria-selected={status === entry.key}
              className={`status-tab status-tab-${entry.key}${status === entry.key ? " is-active" : ""}`}
              onClick={() => {
                setStatus(entry.key);
                setPage(1);
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <form className="admin-search" role="search" onSubmit={submitSearch}>
          <Icon name="search" size={15} />
          <input
            value={qInput}
            onChange={(event) => setQInput(event.target.value)}
            placeholder="搜索标题、说明、方言、地区或投稿者"
            aria-label="搜索内容"
            maxLength={50}
          />
          <button type="submit" className="btn btn-ghost btn-xs">搜索</button>
        </form>

        <div className="admin-filters">
          <label className="admin-filter">
            <span>类型</span>
            <select
              className="select select-sm"
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">全部类型</option>
              {CONTENT_TYPES.map((entry) => (
                <option key={entry.value} value={entry.value}>{entry.label}</option>
              ))}
            </select>
          </label>
          <label className="admin-filter">
            <span>方言</span>
            <select
              className="select select-sm"
              value={languageId}
              onChange={(event) => {
                setLanguageId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">全部方言</option>
              {languages.map((language) => (
                <option key={language.id} value={language.id}>{language.name}</option>
              ))}
            </select>
          </label>
          <label className="admin-filter">
            <span>地区</span>
            <select
              className="select select-sm"
              value={regionId}
              onChange={(event) => {
                setRegionId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">全部地区</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id}>{region.name}</option>
              ))}
            </select>
          </label>
          <label className="admin-filter">
            <span>精选</span>
            <select
              className="select select-sm"
              value={featured}
              onChange={(event) => {
                setFeatured(event.target.value);
                setPage(1);
              }}
            >
              <option value="">全部</option>
              <option value="true">仅精选</option>
              <option value="false">未精选</option>
            </select>
          </label>
          <label className="admin-filter">
            <span>排序</span>
            <select
              className="select select-sm"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          {hasFilters ? (
            <button type="button" className="btn btn-text btn-xs" onClick={resetFilters}>
              清空筛选
            </button>
          ) : null}
        </div>
      </div>

      <div className="admin-body">
        {loading ? (
          <SkeletonGrid count={3} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => setAttempt((value) => value + 1)} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon="archive"
            title={hasFilters ? "没有符合条件的收藏" : "内容库还是空的"}
            description={hasFilters ? "试试放宽筛选条件，或清空后再看。" : "投稿通过审核后会出现在这里。"}
            action={
              hasFilters ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
                  清空筛选
                </button>
              ) : null
            }
          />
        ) : (
          <>
            <ul className="admin-content-list">
              {data.items.map((item) => (
                <li key={item.id} className="admin-content-row">
                  <div className="admin-content-main">
                    <div className="admin-content-title">
                      <Link href={`/admin/collections/detail?id=${encodeURIComponent(item.id)}`} className="review-title">
                        {item.title}
                      </Link>
                      <StatusBadge status={item.status} />
                      {item.featured ? (
                        <span className="admin-featured-tag">
                          <Icon name="star" size={11} />
                          精选
                        </span>
                      ) : null}
                    </div>
                    <p className="review-meta">
                      <span className="review-submitter">
                        <Icon name="user" size={13} />
                        {item.submitter.displayName}
                        <span className="review-username">@{item.submitter.username}</span>
                      </span>
                      <span className="dot" aria-hidden="true" />
                      <span>{CONTENT_TYPE_LABEL[item.contentType]}</span>
                      <span className="dot" aria-hidden="true" />
                      <span>{item.language?.name ?? "方言暂不确定"}</span>
                      <span className="dot" aria-hidden="true" />
                      <span>{item.region.name}</span>
                      <span className="dot" aria-hidden="true" />
                      <span>更新于 {formatDateTime(item.updatedAt)}</span>
                    </p>
                    {item.lastReview ? (
                      <p className={cx("review-reason", item.lastReview.action === "publish" && "is-ok")}>
                        {item.lastReview.action === "publish"
                          ? `发布于 ${formatDateTime(item.lastReview.createdAt)}`
                          : item.lastReview.action === "unpublish"
                            ? `下架于 ${formatDateTime(item.lastReview.createdAt)}${item.lastReview.reason ? ` · ${item.lastReview.reason}` : ""}`
                            : `退回原因：${item.lastReview.reason ?? "—"}`}
                      </p>
                    ) : null}
                  </div>
                  <div className="admin-content-actions">
                    <button
                      type="button"
                      className={cx("admin-star-btn", item.featured && "is-on")}
                      onClick={() => toggleFeatured(item)}
                      disabled={item.status !== "published" || busyId === item.id}
                      aria-pressed={item.featured}
                      aria-label={item.featured ? `取消精选《${item.title}》` : `将《${item.title}》设为精选`}
                      title={
                        item.status === "published"
                          ? item.featured ? "取消精选" : "设为精选"
                          : "仅已发布内容可设为精选"
                      }
                    >
                      <Icon name="star" size={17} />
                    </button>
                    <Link href={`/admin/collections/detail?id=${encodeURIComponent(item.id)}`} className="btn btn-outline btn-sm">
                      查看
                    </Link>
                    {item.status === "published" ? (
                      <button
                        type="button"
                        className="btn btn-text btn-sm admin-danger-text"
                        onClick={() => setUnpublishTarget(item)}
                        disabled={busyId === item.id}
                      >
                        下架
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination
              page={page}
              limit={data.limit}
              total={data.total}
              onChange={setPage}
              itemLabel="条内容"
            />
          </>
        )}
      </div>

      {unpublishTarget ? (
        <ReasonDialog
          title="下架这条收藏？"
          description={`《${unpublishTarget.title}》将从收藏馆、详情页与方言地图中移除，公开音频与主视觉会被删除，私有原件仍保留。`}
          label="下架原因"
          hint="2–200 字，仅管理员可见"
          placeholder="例如：录音授权需要重新确认，先下架核查。"
          submitText="确认下架"
          minLength={2}
          maxLength={200}
          loading={busyId === unpublishTarget.id}
          onSubmit={confirmUnpublish}
          onClose={() => !busyId && setUnpublishTarget(null)}
        />
      ) : null}
    </div>
  );
}