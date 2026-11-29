"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/providers/auth-provider";
import { currentPathWithSearch } from "@/lib/route-params";
import { LoadingBlock } from "@/components/ui/State";

export function RequireUser({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(currentPathWithSearch())}`);
    }
  }, [loading, user, router, pathname]);

  if (loading || !user) {
    return (
      <div className="container guard-wrap">
        <LoadingBlock label="正在确认登录状态" lines={2} />
      </div>
    );
  }

  return <>{children}</>;
}

export function RequireRole({
  role,
  children,
}: {
  role: "contributor" | "reviewer";
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(currentPathWithSearch())}`);
      return;
    }
    if (user.role !== role) {
      router.replace(user.role === "reviewer" ? "/admin" : "/submit");
    }
  }, [loading, user, role, router, pathname]);

  if (loading || !user || user.role !== role) {
    return (
      <div className="container guard-wrap">
        <LoadingBlock label="正在确认登录状态" lines={2} />
      </div>
    );
  }

  return <>{children}</>;
}