import type { Metadata } from "next";
import { AdminOverviewView } from "@/components/admin/AdminOverviewView";

export const metadata: Metadata = {
  title: "管理端 · 总览",
};

export default function AdminHomePage() {
  return <AdminOverviewView />;
}