import type { Metadata } from "next";
import { AdminUsersView } from "@/components/admin/AdminUsersView";

export const metadata: Metadata = {
  title: "管理端 · 用户",
};

export default function AdminUsersPage() {
  return <AdminUsersView />;
}