/**
 * Europe/Helsinki wall-clock helpers for the admin interface.
 *
 * Convention: the admin picks Helsinki time and every player-facing page
 * formats in Helsinki time, so what you pick is exactly what players see.
 * A datetime-local input value is a naive string ("YYYY-MM-DDTHH:mm");
 * it is interpreted as Helsinki wall-clock regardless of the admin's
 * browser timezone and converted to a real UTC instant with the
 * DST-correct offset (UTC+2 winter, UTC+3 summer).
 */

/** Offset of Europe/Helsinki from UTC, in ms, at the given instant. */
function helsinkiOffsetMs(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Helsinki",
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second")
  );
  return asUtc - date.getTime();
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Naive datetime-local value ("2027-01-08T16:00") -> ISO UTC instant.
 * Returns "" when the value does not parse.
 */
export function helsinkiIsoFromNaive(naive: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(naive)) return "";
  const asUtc = Date.parse(naive + ":00Z");
  if (isNaN(asUtc)) return "";
  const offset = helsinkiOffsetMs(new Date(asUtc));
  return new Date(asUtc - offset).toISOString();
}

/** ISO timestamp -> naive datetime-local value in Helsinki wall-clock. */
export function helsinkiNaiveFromIso(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const local = new Date(d.getTime() + helsinkiOffsetMs(d));
  return (
    local.getUTCFullYear() +
    "-" + pad(local.getUTCMonth() + 1) +
    "-" + pad(local.getUTCDate()) +
    "T" + pad(local.getUTCHours()) +
    ":" + pad(local.getUTCMinutes())
  );
}

/** Naive datetime-local value -> "08.01.2027 - 16:00" for the echo line. */
export function helsinkiDisplayFromNaive(naive: string): string {
  const m = naive.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return "";
  return m[3] + "." + m[2] + "." + m[1] + " - " + m[4] + ":" + m[5];
}
