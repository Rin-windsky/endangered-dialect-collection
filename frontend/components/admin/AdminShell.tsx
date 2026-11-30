"use client";

import type { ReactNode } from "react";
import { SiteLink as Link } from "@/components/ui/SiteLink";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/providers/auth-provider";
import { cx } from "@/lib/constants";
import { normalizePathname } from "@/lib/route-params";
import { RequireRole } from "@/components/layout/AuthGuard";
import { Icon, type IconName } from "@/components/ui/Icon";

const ADMIN_NAV: {
  href: string;
  label: string;
  icon: IconName;
  exact?: boolean;
}[] = [
  { href: "/admin", label: "总览", icon: "compass", exact: true },
  { href: "/admin/review", label: "审核队列", icon: "check" },
  { href: "/admin/collections", label: "内容库", icon: "archive" },
  { href: "/admin/users", label: "用户", icon: "user" },
  { href: "/admin/dictionaries", label: "方言字典", icon: "book" },
];

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <RequireRole role="reviewer">
      <AdminShellInner>{children}</AdminShellInner>
    </RequireRole>
  );
}

function AdminShellInner({ children }: { children: ReactNode }) {
  const pathname = normalizePathname(usePathname());
  const { user } = useAuth();

  return (
    <div className="admin-view">
      <div className="container admin-shell">
        <aside className="admin-side">
          <div className="admin-identity">
            <span className="admin-seal" aria-hidden="true">管</span>
            <div className="admin-identity-text">
              <strong>乡音管理端</strong>
              <span>收藏馆运营与审核</span>
            </div>
          </div>

          <nav className="admin-nav" aria-label="管理端导航">
            {ADMIN_NAV.map((item) => {
              const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cx("admin-nav-link", active && "is-active")}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon name={item.icon} size={17} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="admin-side-foot">
            <span className="admin-side-label">当前身份</span>
            <span className="admin-side-user">
              <span className="user-avatar" aria-hidden="true">{user?.displayName.slice(0, 1)}</span>
              {user?.displayName}
              <em>管理员</em>
            </span>
            <Link href="/" className="admin-side-link">
              <Icon name="arrow-left" size={14} />
              回到收藏馆
            </Link>
          </div>
        </aside>

        <div className="admin-main">{children}</div>
      </div>
    </div>
  );
}