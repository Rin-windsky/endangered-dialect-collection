"use client";

import { useRouteParam } from "@/lib/route-params";
import { PublicMuseumView } from "./PublicMuseumView";

export function PublicMuseumRoute() {
  const username = useRouteParam("username");
  return <PublicMuseumView username={username} />;
}
