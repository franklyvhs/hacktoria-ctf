import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminClient from "@/components/AdminClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin — Hacktoria CTF",
  robots: { index: false, follow: false },
};

/**
 * Only super admins may see this page at all: anyone else gets a 404,
 * not a login prompt or an empty admin shell.
 */
export default async function AdminPage() {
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
  return <AdminClient />;
}
