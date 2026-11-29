"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type { AdminLanguageListItem, RegionOption } from "@/lib/types";
import { adminLanguageSchema, flattenZodErrors } from "@/lib/validation";
import { useToast } from "@/lib/providers/toast-provider";
import { Icon } from "@/components/ui/Icon";
import { ConfirmDialog, DialogShell } from "@/components/ui/Modal";
import { ErrorState, LoadingBlock } from "@/components/ui/State";

export function AdminDictionaryView() {
  const { toast } = useToast();
  const [languages, setLanguages] = useState<AdminLanguageListItem[] | null>(null);
  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [editTarget, setEditTarget] = useState<AdminLanguageListItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminLanguageListItem | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      api.get<AdminLanguageListItem[]>("/admin/languages"),
      api.get<RegionOption[]>("/regions?scope=all"),
    ])
      .then(([languageList, regionList]) => {
        if (!active) return;
        setLanguages(languageList);
        setRegions(regionList);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "字典加载失败"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const applyCreated = (created: AdminLanguageListItem) => {
    setLanguages((current) =>
      current
        ? [...current, created].sort((a, b) => a.sortOrder - b.sortOrder)
        : [created],
    );
    setCreateOpen(false);
  };

  const applyUpdated = (updated: AdminLanguageListItem) => {
    setLanguages((current) =>
      current
        ? current
            .map((entry) => (entry.id === updated.id ? updated : entry))
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : current,
    );
    setEditTarget(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.del(`/admin/languages/${deleteTarget.id}`);
      setLanguages((current) =>
        current ? current.filter((entry) => entry.id !== deleteTarget.id) : current,
      );
      toast(`已删除方言「${deleteTarget.name}」`, "success");
      setDeleteTarget(null);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const totalItems = languages?.reduce((sum, entry) => sum + entry.items, 0) ?? 0;

  return (
    <div className="admin-page">
      <header className="page-head admin-page-head">
        <div className="page-head-main">
          <p className="eyebrow">管理端 · 方言字典</p>
          <h1 className="page-title">给声音安放名字</h1>
          <p className="page-lead">
            维护投稿表单中的方言选项与展示顺序。地区为固定行政区划，本期仅供查看。
          </p>
        </div>
        <div className="admin-head-actions">
          <span className="admin-head-note">
            {languages ? `${languages.length} 种方言 · ${totalItems} 条收录` : "正在统计"}
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
            <Icon name="plus" size={15} />
            新增方言
          </button>
        </div>
      </header>

      {loading ? (
        <LoadingBlock label="正在读取字典" />
      ) : error ? (
        <ErrorState description={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : (
        <div className="admin-dict-grid">
          <section className="admin-panel">
            <header className="admin-panel-head">
              <h2 className="aside-title">
                <Icon name="book" size={15} />
                方言
              </h2>
              <span className="admin-panel-note">排序值越小越靠前</span>
            </header>
            <div className="admin-table-wrap">
              <table className="admin-table admin-table-compact">
                <thead>
                  <tr>
                    <th scope="col">名称</th>
                    <th scope="col">排序</th>
                    <th scope="col">收录</th>
                    <th scope="col" className="admin-table-actions-head">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {(languages ?? []).map((language) => (
                    <tr key={language.id}>
                      <td><strong>{language.name}</strong></td>
                      <td className="admin-table-num">{language.sortOrder}</td>
                      <td className="admin-table-num">{language.items}</td>
                      <td>
                        <span className="admin-table-actions">
                          <button
                            type="button"
                            className="btn btn-text btn-xs"
                            onClick={() => setEditTarget(language)}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            className="btn btn-text btn-xs admin-danger-text"
                            onClick={() => setDeleteTarget(language)}
                            disabled={language.items > 0}
                            title={language.items > 0 ? "仍有内容使用该方言，暂不能删除" : undefined}
                          >
                            删除
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="admin-panel-foot">
              删除前需确保没有内容使用该方言；已有内容不受名称调整影响。
            </p>
          </section>

          <section className="admin-panel">
            <header className="admin-panel-head">
              <h2 className="aside-title">
                <Icon name="map" size={15} />
                地区
              </h2>
              <span className="admin-panel-note">固定行政区划</span>
            </header>
            <ul className="admin-region-grid">
              {regions.map((region) => (
                <li key={region.id} className={region.count ? "is-covered" : undefined}>
                  <span className="admin-region-name">{region.name}</span>
                  <span className="admin-region-count">
                    {region.count ? `${region.count} 条` : "暂无"}
                  </span>
                </li>
              ))}
            </ul>
            <p className="admin-panel-foot">
              地区名称与地图边界来自内置行政区划，如需调整请联系开发维护。
            </p>
          </section>
        </div>
      )}

      {createOpen ? (
        <AdminLanguageDialog
          onClose={() => setCreateOpen(false)}
          onSaved={applyCreated}
          nextSortOrder={
            Math.max(0, ...(languages ?? []).map((entry) => entry.sortOrder)) + 1
          }
        />
      ) : null}

      {editTarget ? (
        <AdminLanguageDialog
          language={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={applyUpdated}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title={`删除方言「${deleteTarget.name}」？`}
          description="删除后，投稿表单中将不再提供该方言选项，已有内容需另行调整。"
          confirmText="确认删除"
          tone="danger"
          loading={busy}
          onConfirm={confirmDelete}
          onClose={() => !busy && setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}

function AdminLanguageDialog({
  language,
  nextSortOrder,
  onClose,
  onSaved,
}: {
  language?: AdminLanguageListItem;
  nextSortOrder?: number;
  onClose: () => void;
  onSaved: (language: AdminLanguageListItem) => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(language?.name ?? "");
  const [sortOrder, setSortOrder] = useState(
    language ? String(language.sortOrder) : nextSortOrder != null ? String(nextSortOrder) : "",
  );
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setFormError(null);
    const parsed = adminLanguageSchema.safeParse({
      name,
      sortOrder: sortOrder.trim() === "" ? undefined : Number(sortOrder),
    });
    if (!parsed.success) {
      setFields(flattenZodErrors(parsed.error));
      return;
    }

    setLoading(true);
    setFields({});
    try {
      const saved = language
        ? await api.patch<AdminLanguageListItem>(`/admin/languages/${language.id}`, parsed.data)
        : await api.post<AdminLanguageListItem>("/admin/languages", parsed.data);
      toast(language ? "方言已更新" : `已新增方言「${saved.name}」`, "success");
      onSaved(saved);
    } catch (error) {
      if (isApiError(error) && error.fields) setFields(error.fields);
      setFormError(errorMessage(error, "保存失败"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <DialogShell
      title={language ? `编辑「${language.name}」` : "新增方言"}
      description={
        language
          ? "调整名称不影响已有内容，只影响投稿表单与筛选中的显示。"
          : "新增的方言会出现在投稿表单与内容库筛选中。"
      }
      onClose={() => !loading && onClose()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={loading}>
            {loading ? "保存中…" : "保存"}
          </button>
        </>
      }
    >
      <div className="field">
        <label className="field-label" htmlFor="admin-language-name">方言名称</label>
        <input
          id="admin-language-name"
          className={`input${fields.name ? " has-error" : ""}`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="例如：晋语 · 太原话"
          maxLength={20}
          aria-invalid={Boolean(fields.name)}
        />
        {fields.name ? <p className="field-error">{fields.name}</p> : null}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="admin-language-sort">
          排序值 <span className="field-optional">选填</span>
        </label>
        <input
          id="admin-language-sort"
          className={`input${fields.sortOrder ? " has-error" : ""}`}
          type="number"
          inputMode="numeric"
          min={0}
          max={999}
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value)}
          placeholder="留空则自动排在最后"
          aria-invalid={Boolean(fields.sortOrder)}
        />
        {fields.sortOrder ? (
          <p className="field-error">{fields.sortOrder}</p>
        ) : (
          <p className="field-hint">0–999 的整数，越小越靠前。</p>
        )}
      </div>

      {language && language.items > 0 ? (
        <div className="form-alert" role="status">
          <Icon name="info" size={15} />
          <span>当前有 {language.items} 条内容使用该方言，改名后这些内容会同步显示新名称。</span>
        </div>
      ) : null}

      {formError ? (
        <div className="form-alert" role="alert">
          <Icon name="alert" size={15} />
          <span>{formError}</span>
        </div>
      ) : null}
    </DialogShell>
  );
}