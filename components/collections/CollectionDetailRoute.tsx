"use client";

import { useRouteParam } from "@/lib/route-params";
import { DetailView } from "./DetailView";

export function CollectionDetailRoute() {
  const id = useRouteParam("id");
  return <DetailView id={id} />;
}
