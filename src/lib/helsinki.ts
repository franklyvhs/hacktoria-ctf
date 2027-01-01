/**
 * Europe/Helsinki wall-clock helpers for the admin interface.
 *
 * Convention: the admin types Helsinki time and every player-facing page
 * formats in Helsinki time, so what you type is exactly what players see.
 * DST is handled by computing the real Helsinki offset for the given date
 * (UTC+2 in winter, UTC+3 in summer), never a fixed offset.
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
 * "08.01.2027 - 16:00" (or "8.1.2027 16:00") -> "2027-01-08T16:00"
 * (naive Helsinki wall-clock). Returns "" when the string does not match.
 */
function parseDisplay(input: string): string {
  const m = input
    .trim()
    .match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\D+(\d{1,2}):(\d{2})$/);
  if (!m) return "";
  const [, d, mo, y, h, mi] = m;
  if (Number(h) > 23 || Number(mi) > 59) return "";
  return y + "-" + pad(Number(mo)) + "-" + pad(Number(d)) + "T" + pad(Number(h)) + ":" + mi;
}

/**
 * Helsinki display string -> ISO UTC instant ("...Z"), DST-correct.
 * Returns "" for invalid input.
 */
export function helsinkiIsoFromDisplay(input: string): string {
  const naive = parseDisplay(input);
  if (!naive) return "";
  const asUtc = Date.parse(naive + ":00Z");
  if (isNaN(asUtc)) return "";
  const offset = helsinkiOffsetMs(new Date(asUtc));
  return new Date(asUtc - offset).toISOString();
}

/** ISO timestamp -> "08.01.2027 - 16:00" in Helsinki wall-clock. */
export function helsinkiDisplayFromIso(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const local = new Date(d.getTime() + helsinkiOffsetMs(d));
  return (
    pad(local.getUTCDate()) +
    "." +
    pad(local.getUTCMonth() + 1) +
    "." +
    local.getUTCFullYear() +
    " - " +
    pad(local.getUTCHours()) +
    ":" +
    pad(local.getUTCMinutes())
  );
}
