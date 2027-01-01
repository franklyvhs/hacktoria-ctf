export function supabaseUrl(): string {
  // Validate the env URL early: a trailing slash or stray path breaks
  // PostgREST request paths (PGRST125 "Invalid path specified in request
  // URL") while Auth happens to tolerate it, which makes it confusing.
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(trimmed)) {
    throw new Error(
      'Invalid NEXT_PUBLIC_SUPABASE_URL: expected exactly "https://<project-ref>.supabase.co" ' +
      "(no trailing slash, no path, no spaces). Current value: \"" + raw + "\""
    );
  }
  return trimmed;
}

export function supabaseAnonKey(): string {
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  if (!key) {
    throw new Error(
      "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel"
    );
  }
  return key;
}