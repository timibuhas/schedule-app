import { AppShell } from "@/components/Nav";
import { requireAdmin } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AppShell user={await requireAdmin()}>{children}</AppShell>;
}
