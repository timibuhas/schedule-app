import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser();
  if (user?.status !== "ACTIVE") redirect("/autentificare");
  redirect(user.role === "ADMIN" ? "/admin/program" : "/app");
}
