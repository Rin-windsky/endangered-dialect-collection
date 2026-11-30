"use client";

import type { AnchorHTMLAttributes } from "react";
import { htmlHref } from "@/lib/route-params";

type SiteLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
};

// 静态托管只把精确的 <route>.html 映射为页面，站内链接统一指向真实文件，避免无后缀路由 404。
export function SiteLink({ href, ...rest }: SiteLinkProps) {
  return <a href={htmlHref(href)} {...rest} />;
}
