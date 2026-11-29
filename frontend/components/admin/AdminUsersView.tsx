"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import type { AdminUserListItem, Role } from "@/lib/types";
import { formatDate } from "@/lib/constants";
import { useAuth } from "@/lib/providers/auth-provider";
import { useToast } from "@/lib/providers/toast-provider";
import { Icon } from "@/components/ui/Icon";
import { ConfirmDialog } from "@/components/ui/Modal";
import { ErrorState, LoadingBlock } from "@/components/ui/State";
import { AdminCreateUserDialog, AdminResetPasswordDialog } from "./AdminUserDialogs";

const ROLE_LABEL: Record<Role, string> = {
  contributor: "投稿者",
  reviewer: "管理员",
};

export function AdminUsersView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<AdminUserListItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [roleTarget, setRoleTarget] = useState<AdminUserListItem | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<AdminUserListItem | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<AdminUserListItem[]>("/admin/users")
      .then((result) => {
        if (active) setItems(result);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "账号列表加载失败"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const filtered = useMemo(() => {
    if (!items) return [];
    const query = keyword.trim().toLowerCase();
    if (!query) return items;
    return items.filter(
      (entry) =>
        entry.username.toLowerCase().includes(query) ||
        entry.displayName.toLowerCase().includes(query),
    );
  }, [items, keyword]);

  const reviewerCount = items?.filter((entry) => entry.role === "reviewer").length ?? 0;

  const changeRole = async () => {
    if (!roleTarget) return;
    const nextRole: Role = roleTarget.role === "reviewer" ? "contributor" : "reviewer";
    setBusy(true);
    try {
      const updated = await api.patch<AdminUserListItem>(`/admin/users/${roleTarget.id}/role`, {
        role: nextRole,
      });
      setItems((current) =>
        current ? current.map((entry) => (entry.id === updated.id ? updated : entry)) : current,
      );
      toast(`@${updated.username} 已设为${ROLE_LABEL[updated.role]}`, "success");
      setRoleTarget(null);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-page">
      <header className="page-head admin-page-head">
        <div className="page-head-main">
          <p className="eyebrow">管理端 · 用户</p>
          <h1 className="page-title">一起守护乡音的人</h1>
          <p className="page-lead">
            管理投稿者与管理员账号。至少保留一位管理员；账号角色与密码调整会即时生效。
          </p>
        </div>
        <div className="admin-head-actions">
          <span className="admin-head-note">
            {items ? `${items.length} 位用户 · ${reviewerCount} 位管理员` : "正在统计"}
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
            <Icon name="plus" size={15} />
            新增账号
          </button>
        </div>
      </header>

      <div className="admin-filter-bar">
        <form className="admin-search admin-search-wide" role="search" onSubmit={(event) => event.preventDefault()}>
          <Icon name="search" size={15} />
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索用户名或昵称"
            aria-label="搜索用户"
          />
        </form>
        <p className="admin-filter-note">
          <Icon name="info" size={14} />
          管理员可审核内容、管理用户与方言字典。
        </p>
      </div>

      <div className="admin-body">
        {loading ? (
          <LoadingBlock label="正在读取账号" />
        ) : error ? (
          <ErrorState description={error} onRetry={() => setAttempt((value) => value + 1)} />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">账号</th>
                  <th scope="col">角色</th>
                  <th scope="col">投稿</th>
                  <th scope="col">加入时间</th>
                  <th scope="col" className="admin-table-actions-head">操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const isSelf = entry.id === user?.id;
                  return (
                    <tr key={entry.id}>
                      <td>
                        <span className="admin-user-cell">
                          <span className="admin-user-avatar" aria-hidden="true">
                            {entry.displayName.slice(0, 1)}
                          </span>
                          <span className="admin-user-text">
                            <strong>{entry.displayName}</strong>
                            <span>@{entry.username}{isSelf ? " · 当前账号" : ""}</span>
                          </span>
                        </span>
                      </td>
                      <td>
                        <span className={`admin-role-tag admin-role-${entry.role}`}>
                          {ROLE_LABEL[entry.role]}
                        </span>
                      </td>
                      <td className="admin-table-num">{entry.submissions}</td>
                      <td className="admin-table-date">{formatDate(entry.createdAt)}</td>
                      <td>
                        <span className="admin-table-actions">
                          <button
                            type="button"
                            className="btn btn-text btn-xs"
                            onClick={() => setRoleTarget(entry)}
                            disabled={isSelf}
                            title={isSelf ? "不能修改自己的角色" : undefined}
                          >
                            {entry.role === "reviewer" ? "设为投稿者" : "设为管理员"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-text btn-xs"
                            onClick={() => setPasswordTarget(entry)}
                          >
                            重置密码
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length === 0 ? (
              <p className="admin-table-empty">没有匹配的账号。</p>
            ) : null}
          </div>
        )}
      </div>

      {createOpen ? (
        <AdminCreateUserDialog
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setItems((current) => (current ? [created, ...current] : [created]));
            setCreateOpen(false);
          }}
        />
      ) : null}

      {roleTarget ? (
        <ConfirmDialog
          title={
            roleTarget.role === "reviewer"
              ? `将 @${roleTarget.username} 设为投稿者？`
              : `将 @${roleTarget.username} 设为管理员？`
          }
          description={
            roleTarget.role === "reviewer"
              ? "该账号将失去审核、内容库、用户与字典的管理权限，已发布内容不受影响。"
              : "管理员可以审核内容、下架已发布收藏、管理用户与方言字典，请确认此人可信。"
          }
          confirmText="确认调整"
          tone={roleTarget.role === "reviewer" ? "danger" : "default"}
          loading={busy}
          onConfirm={changeRole}
          onClose={() => !busy && setRoleTarget(null)}
        />
      ) : null}

      {passwordTarget ? (
        <AdminResetPasswordDialog
          user={passwordTarget}
          onClose={() => setPasswordTarget(null)}
        />
      ) : null}
    </div>
  );
}