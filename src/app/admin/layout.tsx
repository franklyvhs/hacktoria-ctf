import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import AdminNav from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin — Hacktoria CTF",
  robots: { index: false, follow: false },
  icons: {
    icon: "/brand/hacktoria-favicon-admin.svg",
  },
};

/**
 * Gate: every /admin page requires a signed-in super admin.
 * Anyone else gets a 404, not a login prompt or an empty admin shell.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let ok = false;
  if (user) {
    const { data: isAdmin } = await supabase.rpc("is_super_admin", { p_user: user.id });
    ok = !!isAdmin;
  }
  if (!ok) notFound();

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        admin
      </h1>
      <AdminNav />
      <div className="admin-content">{children}</div>
    </>
  );
}
