"use client";

import { useRouteParam } from "@/lib/route-params";
import { EditSubmissionView } from "./EditSubmissionView";

export function EditSubmissionRoute() {
  const id = useRouteParam("id");
  return <EditSubmissionView id={id} />;
}
