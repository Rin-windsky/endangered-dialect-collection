"use client";

import { useState } from "react";
import { SiteLink as Link } from "@/components/ui/SiteLink";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import type { ItemStatus } from "@/lib/types";
import { useToast } from "@/lib/providers/toast-provider";
import { Icon } from "@/components/ui/Icon";
import { ReasonDialog } from "@/components/ui/Modal";

export function AdminCollectionActions({
  itemId,
  status,
  title,
  featured,
  onUpdated,
}: {
  itemId: string;
  status: ItemStatus;
  title: string;
  featured: boolean;
  onUpdated: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);

  const toggleFeatured = async () => {
    setBusy(true);
    try {
      await api.patch(`/admin/collections/${itemId}/featured`, { featured: !featured });
      toast(!featured ? "已设为精选，首页将优先展示" : "已取消精选", "success");
      onUpdated();
    } catch (error) {
      toast(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async (reason: string) => {
    setBusy(true);
    try {
      await api.post(`/admin/collections/${itemId}/unpublish`, { reason });
      toast("已下架，公开媒体已移除", "success");
      setUnpublishOpen(false);
      onUpdated();
    } catch (error) {
      toast(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  };

  if (status === "pending") {
    return (
      <div className="review-actions">
        <h3 className="aside-title">管理操作</h3>
        <p className="review-actions-note">这条投稿还在待审核队列里，核對信息后可直接审核。</p>
        <Link href={`/admin/review/detail?id=${encodeURIComponent(itemId)}`} className="btn btn-primary btn-wide">
          <Icon name="check" size={17} />
          进入审核工作台
        </Link>
        <p className="aside-fineprint">审核记录只追加，不可修改或删除。</p>
      </div>
    );
  }

  if (status === "needs_changes") {
    return (
      <div className="review-readonly">
        <h3 className="aside-title">
          <Icon name="clock" size={15} />
          等待补充
        </h3>
        <p>已退回补充，等待投稿者修改并重新提交；重新提交后会回到待审核队列。</p>
      </div>
    );
  }

  if (status === "withdrawn") {
    return (
      <div className="review-readonly">
        <h3 className="aside-title">
          <Icon name="lock" size={15} />
          只读状态
        </h3>
        <p>这条内容已撤回或下架，公开页面与地图入口不再展示；私有原件仍保留在存储中。</p>
      </div>
    );
  }

  return (
    <div className="review-actions">
      <h3 className="aside-title">管理操作</h3>
      <p className="review-actions-note">已发布内容可调整精选状态，或临时下架核查。</p>
      <button
        type="button"
        className={`btn btn-wide ${featured ? "btn-outline" : "btn-primary"}`}
        onClick={toggleFeatured}
        disabled={busy}
      >
        <Icon name="star" size={16} />
        {featured ? "取消精选" : "设为精选"}
      </button>
      <Link href={`/collections/detail?id=${encodeURIComponent(itemId)}`} className="btn btn-outline btn-wide">
        <Icon name="eye" size={16} />
        查看公开页
      </Link>
      <button
        type="button"
        className="btn btn-text btn-wide admin-danger-text"
        onClick={() => setUnpublishOpen(true)}
        disabled={busy}
      >
        下架内容
      </button>
      <p className="aside-fineprint">下架会删除公开媒体并清除精选标记，操作会记录在审核时间线中。</p>

      {unpublishOpen ? (
        <ReasonDialog
          title="下架这条收藏？"
          description={`《${title}》将从收藏馆、详情页与方言地图中移除，公开音频与主视觉会被删除，私有原件仍保留。`}
          label="下架原因"
          hint="2–200 字，仅管理员可见"
          placeholder="例如：录音授权需要重新确认，先下架核查。"
          submitText="确认下架"
          minLength={2}
          maxLength={200}
          loading={busy}
          onSubmit={unpublish}
          onClose={() => !busy && setUnpublishOpen(false)}
        />
      ) : null}
    </div>
  );
}