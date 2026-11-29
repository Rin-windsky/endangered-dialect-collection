"use client";

import { useRouteParam } from "@/lib/route-params";
import { MySubmissionDetailView } from "./MySubmissionDetailView";

export function MySubmissionDetailRoute() {
  const id = useRouteParam("id");
  return <MySubmissionDetailView id={id} />;
}
