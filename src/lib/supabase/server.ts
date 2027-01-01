import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseUrl, supabaseAnonKey } from "./url";

export function createClient() {
  // Fail with a clear message instead of a cryptic server-side exception
  // when the deployment is missing or has malformed Supabase configuration.
  supabaseUrl();
  supabaseAnonKey();
  const cookieStore = cookies();
  return createServerClient(
    supabaseUrl(),
    supabaseAnonKey(),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options as never)
            );
          } catch {
            // Server components cannot set cookies; middleware handles refresh.
          }
        },
      },
    }
  );
}