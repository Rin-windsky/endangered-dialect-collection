"use client";

import { useCallback, useEffect, useState } from "react";
import { SiteLink as Link } from "@/components/ui/SiteLink";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import type { AdminOverview } from "@/lib/types";
import { CONTENT_TYPE_LABEL, formatDateTime } from "@/lib/constants";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/ui/State";

export function AdminOverviewView() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .get<AdminOverview>("/admin/overview")
      .then(setData)
      .catch((err) => setError(errorMessage(err, "管理总览加载失败")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load, attempt]);

  if (loading) {
    return (
      <div className="admin-page">
        <LoadingBlock label="正在整理馆藏数据" lines={3} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="admin-page">
        <ErrorState description={error ?? "管理总览加载失败"} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  const { totals } = data;
  const maxRegion = data.byRegion.length > 0 ? data.byRegion[0].count : 1;

  return (
    <div className="admin-page">
      <header className="page-head admin-page-head">
        <div className="page-head-main">
          <p className="eyebrow">管理端 · 总览</p>
          <h1 className="page-title">守住每一段乡音</h1>
          <p className="page-lead">
            这里汇总馆藏流转、待办审核与地区覆盖。先处理等待中的声音，再慢慢打理已经留下的部分。
          </p>
        </div>
        <div className="admin-head-actions">
          <span className="admin-head-note">共 {totals.items} 条收藏</span>
          <Link href="/admin/review" className="btn btn-primary btn-sm">
            <Icon name="check" size={15} />
            处理待审核
          </Link>
        </div>
      </header>

      <section className="admin-stats" aria-label="馆藏概况">
        <Link href="/admin/review" className="admin-stat admin-stat-pending">
          <span className="admin-stat-icon" aria-hidden="true"><Icon name="clock" size={17} /></span>
          <strong className="admin-stat-value tnum">{totals.pending}</strong>
          <span className="admin-stat-label">待审核</span>
          <span className="admin-stat-note">等待倾听与判断</span>
        </Link>
        <div className="admin-stat admin-stat-published">
          <span className="admin-stat-icon" aria-hidden="true"><Icon name="check" size={17} /></span>
          <strong className="admin-stat-value tnum">{totals.published}</strong>
          <span className="admin-stat-label">已发布</span>
          <span className="admin-stat-note">正在被听见</span>
        </div>
        <div className="admin-stat admin-stat-needs">
          <span className="admin-stat-icon" aria-hidden="true"><Icon name="alert" size={17} /></span>
          <strong className="admin-stat-value tnum">{totals.needsChanges}</strong>
          <span className="admin-stat-label">需补充</span>
          <span className="admin-stat-note">等待投稿者修改</span>
        </div>
        <div className="admin-stat admin-stat-withdrawn">
          <span className="admin-stat-icon" aria-hidden="true"><Icon name="archive" size={17} /></span>
          <strong className="admin-stat-value tnum">{totals.withdrawn}</strong>
          <span className="admin-stat-label">已撤回</span>
          <span className="admin-stat-note">仍在私有区留存</span>
        </div>
        <div className="admin-stat admin-stat-featured">
          <span className="admin-stat-icon" aria-hidden="true"><Icon name="star" size={17} /></span>
          <strong className="admin-stat-value tnum">{totals.featured}</strong>
          <span className="admin-stat-label">精选</span>
          <span className="admin-stat-note">首页优先展示</span>
        </div>
        <Link href="/admin/users" className="admin-stat admin-stat-users">
          <span className="admin-stat-icon" aria-hidden="true"><Icon name="user" size={17} /></span>
          <strong className="admin-stat-value tnum">{totals.users}</strong>
          <span className="admin-stat-label">用户</span>
          <span className="admin-stat-note">{totals.reviewers} 位管理员</span>
        </Link>
      </section>

      <div className="admin-overview-grid">
        <section className="panel admin-panel">
          <div className="admin-panel-head">
            <h2 className="section-label">
              <Icon name="clock" size={15} />
              待审核队列
            </h2>
            <Link href="/admin/review" className="admin-panel-link">
              全部
              <Icon name="arrow-right" size={13} />
            </Link>
          </div>
          {data.queue.length === 0 ? (
            <EmptyState title="队列已经清空" description="暂时没有等待审核的投稿。" icon="check" />
          ) : (
            <ul className="admin-mini-list">
              {data.queue.map((item) => (
                <li key={item.id}>
                  <Link href={`/admin/review/detail?id=${encodeURIComponent(item.id)}`} className="admin-mini-row">
                    <span className="admin-mini-main">
                      <strong>{item.title}</strong>
                      <span>
                        {item.submitter.displayName}
                        <span className="dot" aria-hidden="true" />
                        {item.region.name}
                        <span className="dot" aria-hidden="true" />
                        {formatDateTime(item.createdAt)}
                      </span>
                    </span>
                    <Icon name="chevron-right" size={15} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel admin-panel">
          <div className="admin-panel-head">
            <h2 className="section-label">
              <Icon name="refresh" size={15} />
              最近更新
            </h2>
            <Link href="/admin/collections" className="admin-panel-link">
              内容库
              <Icon name="arrow-right" size={13} />
            </Link>
          </div>
          <ul className="admin-mini-list">
            {data.recent.map((item) => (
              <li key={item.id}>
                <Link href={`/admin/collections/detail?id=${encodeURIComponent(item.id)}`} className="admin-mini-row">
                  <span className="admin-mini-main">
                    <strong>
                      {item.title}
                      <StatusBadge status={item.status} />
                    </strong>
                    <span>
                      {CONTENT_TYPE_LABEL[item.contentType]}
                      <span className="dot" aria-hidden="true" />
                      {item.region.name}
                      <span className="dot" aria-hidden="true" />
                      {formatDateTime(item.updatedAt)}
                    </span>
                  </span>
                  <Icon name="chevron-right" size={15} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="admin-overview-grid">
        <section className="panel admin-panel">
          <div className="admin-panel-head">
            <h2 className="section-label">
              <Icon name="map" size={15} />
              地区覆盖
            </h2>
            <span className="admin-panel-note">
              {totals.coveredRegions} / {totals.regions} 个省级地区
            </span>
          </div>
          {data.byRegion.length === 0 ? (
            <p className="admin-panel-empty">还没有已发布内容。</p>
          ) : (
            <ul className="admin-bars">
              {data.byRegion.slice(0, 8).map((region) => (
                <li key={region.regionId} className="admin-bar-row">
                  <span className="admin-bar-name">{region.name}</span>
                  <span className="admin-bar-track">
                    <span
                      className="admin-bar-fill"
                      style={{ width: `${Math.max(8, (region.count / maxRegion) * 100)}%` }}
                    />
                  </span>
                  <span className="admin-bar-count tnum">{region.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel admin-panel">
          <div className="admin-panel-head">
            <h2 className="section-label">
              <Icon name="book" size={15} />
              方言分布
            </h2>
            <span className="admin-panel-note">{totals.languages} 种方言</span>
          </div>
          {data.byLanguage.length === 0 ? (
            <p className="admin-panel-empty">还没有已发布内容。</p>
          ) : (
            <ul className="admin-language-chips">
              {data.byLanguage.map((language) => (
                <li key={language.languageId} className="admin-language-chip">
                  <span>{language.name}</span>
                  <strong className="tnum">{language.count}</strong>
                </li>
              ))}
            </ul>
          )}
          <Link href="/admin/dictionaries" className="admin-panel-link admin-panel-link-block">
            管理方言字典
            <Icon name="arrow-right" size={13} />
          </Link>
        </section>
      </div>
    </div>
  );
}