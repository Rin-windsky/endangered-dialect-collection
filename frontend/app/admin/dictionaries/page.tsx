import type { Metadata } from "next";
import { AdminDictionaryView } from "@/components/admin/AdminDictionaryView";

export const metadata: Metadata = {
  title: "管理端 · 方言字典",
};

export default function AdminDictionariesPage() {
  return <AdminDictionaryView />;
}