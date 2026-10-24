import { AppShell } from "@/components/Nav";
import { requireUser } from "@/lib/auth";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  return <AppShell user={await requireUser()}>{children}</AppShell>;
}
