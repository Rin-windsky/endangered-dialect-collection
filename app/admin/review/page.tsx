import type { Metadata } from "next";
import { ReviewListView } from "@/components/review/ReviewListView";

export const metadata: Metadata = {
  title: "管理端 · 审核队列",
};

export default function AdminReviewPage() {
  return <ReviewListView />;
}