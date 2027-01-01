import { createBrowserClient } from "@supabase/ssr";
import { supabaseUrl, supabaseAnonKey } from "./url";

export function createClient() {
  return createBrowserClient(supabaseUrl(), supabaseAnonKey());
}