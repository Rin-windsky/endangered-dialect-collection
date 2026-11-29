import type { Metadata } from "next";
import { AdminCollectionsView } from "@/components/admin/AdminCollectionsView";

export const metadata: Metadata = {
  title: "管理端 · 内容库",
};

export default function AdminCollectionsPage() {
  return <AdminCollectionsView />;
}