"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { cx } from "@/lib/constants";
import { useAuth } from "@/lib/providers/auth-provider";
import { useToast } from "@/lib/providers/toast-provider";
import { currentPathWithSearch } from "@/lib/route-params";
import { BrushMark } from "./BrushMark";

export function SaveToMuseumButton({ itemId }: { itemId: string }) {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) {
      setSaved(false);
      return;
    }
    let active = true;
    setChecking(true);
    api
      .get<{ saved: boolean }>(`/me/museum/${encodeURIComponent(itemId)}`)
      .then((result) => {
        if (active) setSaved(result.saved);
      })
      .catch(() => {
        // 读取失败时保持未收入状态，点击后会再次尝试。
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [user, itemId]);

  const toggle = async () => {
    if (loading) return;
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(currentPathWithSearch())}`);
      return;
    }
    setBusy(true);
    try {
      if (saved) {
        await api.del(`/me/museum/${encodeURIComponent(itemId)}`);
        setSaved(false);
        toast("已移出私人藏馆", "success");
      } else {
        await api.post(`/me/museum/${encodeURIComponent(itemId)}`);
        setSaved(true);
        toast("已收入私人藏馆", "success");
      }
    } catch (err) {
      toast(errorMessage(err, "藏馆操作失败"), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={cx("detail-tool", saved && "is-saved")}
      onClick={toggle}
      disabled={busy || checking}
      aria-pressed={saved}
      title={saved ? "已收入私人藏馆，点击移出" : "收入私人藏馆"}
    >
      <span className="detail-tool-mark" aria-hidden="true">
        <BrushMark name={saved ? "seal-saved" : "seal"} />
      </span>
      <span className="detail-tool-label">{saved ? "已收入藏馆" : "收入藏馆"}</span>
    </button>
  );
}