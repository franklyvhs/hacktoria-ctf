/**
 * Date/time formatting for server-rendered pages. Server components run in
 * UTC, so anything player-facing is formatted in Europe/Helsinki explicitly
 * rather than trusting the server locale or timezone.
 */

/**
 * Zone abbreviation for Europe/Helsinki at the given instant:
 * "EET" (UTC+2, winter) or "EEST" (UTC+3, summer).
 */
function helsinkiZone(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Helsinki",
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(iso));
  const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "";
  return tz.endsWith("+3") ? "EEST" : "EET";
}

/** Finnish-style date + 24h time, e.g. "05.01.2027 - 18:00 EET". */
export function formatDayTime(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Helsinki",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return (
    get("day") +
    "." +
    get("month") +
    "." +
    get("year") +
    " - " +
    get("hour") +
    ":" +
    get("minute") +
    " " +
    helsinkiZone(iso)
  );
}

/** Finnish-style date only, e.g. "05.01.2027". */
export function formatDay(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Helsinki",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return get("day") + "." + get("month") + "." + get("year");
}

/** Full event duration, e.g. "05.01.2027 - 18:00 → 22:00" (same day)
 *  or "05.01.2027 - 18:00 → 07.01.2027 - 20:00". */
export function formatRange(startsAt: string, endsAt: string): string {
  const start = formatDayTime(startsAt);
  const end = formatDayTime(endsAt);
  const startDay = formatDay(startsAt);
  const endDay = formatDay(endsAt);
  if (startDay === endDay) {
    const endTime = end.split(" - ")[1] ?? end;
    return startDay + " - " + (start.split(" - ")[1] ?? "") + " → " + endTime;
  }
  return start + " → " + end;
}
