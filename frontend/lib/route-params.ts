"use client";

import { useSearchParams } from "next/navigation";

export function useRouteParam(name: string): string {
  return useSearchParams().get(name) ?? "";
}

export function currentPathWithSearch(): string {
  return `${window.location.pathname}${window.location.search}`;
}

// 静态托管的精确页面映射是 <route>.html；站内链接与跳转要用手写 .html 的形式才能命中真实文件。
export function htmlHref(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const hashIndex = path.indexOf("#");
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const queryIndex = withoutHash.indexOf("?");
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex) : "";
  const pathname = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  if (pathname === "/" || pathname.endsWith(".html")) return path;
  return `${pathname.replace(/\/+$/, "")}.html${query}${hash}`;
}

// usePathname() 在 .html 页面上返回带后缀的路径，导航激活态比较前先归一化。
export function normalizePathname(pathname: string): string {
  return pathname.endsWith(".html") ? pathname.slice(0, -5) : pathname;
}

// 命令式站内跳转：整页加载到真实 .html 文件，避免 Next 对无后缀地址发起 RSC 请求而 404。
export function goSite(path: string): void {
  window.location.assign(htmlHref(path));
}

export function shareableLocation(): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${htmlHref(pathname)}${search}`;
}
