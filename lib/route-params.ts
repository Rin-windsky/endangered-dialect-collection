"use client";

import { useSearchParams } from "next/navigation";

export function useRouteParam(name: string): string {
  return useSearchParams().get(name) ?? "";
}

export function currentPathWithSearch(): string {
  return `${window.location.pathname}${window.location.search}`;
}
