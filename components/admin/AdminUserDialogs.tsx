"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type { AdminUserListItem, Role } from "@/lib/types";
import { adminCreateUserSchema, flattenZodErrors } from "@/lib/validation";
import { useToast } from "@/lib/providers/toast-provider";
import { DialogShell } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";

const ROLE_OPTIONS: { value: Role; label: string; note: string }[] = [
  { value: "contributor", label: "投稿者", note: "投稿并管理自己的收藏" },
  { value: "reviewer", label: "管理员", note: "审核内容、管理用户与字典" },
];

export function AdminCreateUserDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (user: AdminUserListItem) => void;
}) {
  const { toast } = useToast();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("contributor");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setFormError(null);
    const parsed = adminCreateUserSchema.safeParse({
      username,
      password,
      displayName: displayName.trim() || undefined,
      role,
    });
    if (!parsed.success) {
      setFields(flattenZodErrors(parsed.error));
      return;
    }

    setLoading(true);
    setFields({});
    try {
      const created = await api.post<AdminUserListItem>("/admin/users", parsed.data);
      toast(`账号 @${created.username} 已创建`, "success");
      onCreated(created);
    } catch (error) {
      if (isApiError(error) && error.fields) setFields(error.fields);
      setFormError(errorMessage(error, "账号创建失败"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <DialogShell
      title="新增管理账号"
      description="为同事开通账号。管理员可以审核内容、管理用户与方言字典，请谨慎授予。"
      onClose={() => !loading && onClose()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={loading}>
            {loading ? "创建中…" : "创建账号"}
          </button>
        </>
      }
    >
      <div className="field">
        <label className="field-label" htmlFor="admin-new-username">用户名</label>
        <input
          id="admin-new-username"
          className={`input${fields.username ? " has-error" : ""}`}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="3–20 位字母、数字或下划线"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={Boolean(fields.username)}
        />
        {fields.username ? <p className="field-error">{fields.username}</p> : null}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="admin-new-display">
          昵称 <span className="field-optional">选填</span>
        </label>
        <input
          id="admin-new-display"
          className={`input${fields.displayName ? " has-error" : ""}`}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          placeholder="不填则与用户名相同"
          maxLength={30}
        />
        {fields.displayName ? <p className="field-error">{fields.displayName}</p> : null}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="admin-new-password">初始密码</label>
        <input
          id="admin-new-password"
          className={`input${fields.password ? " has-error" : ""}`}
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="至少 8 位"
          autoComplete="new-password"
          aria-invalid={Boolean(fields.password)}
        />
        {fields.password ? <p className="field-error">{fields.password}</p> : null}
      </div>

      <div className="field">
        <span className="field-label">角色</span>
        <div className="admin-role-choice" role="radiogroup" aria-label="账号角色">
          {ROLE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={role === option.value}
              className={`admin-role-option${role === option.value ? " is-active" : ""}`}
              onClick={() => setRole(option.value)}
            >
              <span className="admin-role-option-head">
                <Icon name={option.value === "reviewer" ? "seal" : "user"} size={15} />
                {option.label}
              </span>
              <span className="admin-role-option-note">{option.note}</span>
            </button>
          ))}
        </div>
      </div>

      {formError ? (
        <div className="form-alert" role="alert">
          <Icon name="alert" size={15} />
          <span>{formError}</span>
        </div>
      ) : null}
    </DialogShell>
  );
}

export function AdminResetPasswordDialog({
  user,
  onClose,
}: {
  user: AdminUserListItem;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (password.length < 8 || password.length > 72) {
      setError("密码需为 8–72 位");
      return;
    }
    if (password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await api.post(`/admin/users/${user.id}/password`, { password });
      toast(`已重置 @${user.username} 的密码`, "success");
      onClose();
    } catch (err) {
      setError(errorMessage(err, "密码重置失败"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <DialogShell
      title="重置密码"
      description={`为 @${user.username}（${user.displayName}）设置新的登录密码。`}
      onClose={() => !loading && onClose()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={loading}>
            {loading ? "重置中…" : "确认重置"}
          </button>
        </>
      }
    >
      <div className="field">
        <label className="field-label" htmlFor="admin-reset-password">新密码</label>
        <input
          id="admin-reset-password"
          className={`input${error ? " has-error" : ""}`}
          type="password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setError(null);
          }}
          placeholder="8–72 位"
          autoComplete="new-password"
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="admin-reset-confirm">确认新密码</label>
        <input
          id="admin-reset-confirm"
          className={`input${error ? " has-error" : ""}`}
          type="password"
          value={confirm}
          onChange={(event) => {
            setConfirm(event.target.value);
            setError(null);
          }}
          placeholder="再输入一次"
          autoComplete="new-password"
        />
        {error ? <p className="field-error" aria-live="polite">{error}</p> : null}
      </div>
    </DialogShell>
  );
}