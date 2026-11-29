"use client";

import { useRouteParam } from "@/lib/route-params";
import { AdminCollectionDetailView } from "./AdminCollectionDetailView";

export function AdminCollectionDetailRoute() {
  const id = useRouteParam("id");
  return <AdminCollectionDetailView id={id} />;
}
