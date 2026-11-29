"use client";

import { useRouteParam } from "@/lib/route-params";
import { ReviewDetailView } from "./ReviewDetailView";

export function ReviewDetailRoute() {
  const id = useRouteParam("id");
  return <ReviewDetailView id={id} />;
}
