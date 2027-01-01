/** POST an admin action to /api/admin; returns the parsed response. */
export async function adminCall(
  body: Record<string, unknown>
): Promise<{ error?: string; id?: string; ok?: boolean }> {
  const res = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data: unknown = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  return (data && typeof data === "object" ? data : {}) as {
    error?: string;
    id?: string;
    ok?: boolean;
  };
}
