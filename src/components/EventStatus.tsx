const LABELS: Record<string, string> = {
  draft: "upcoming",
  live: "live",
  writeups: "write-ups",
  finalized: "finalized",
};

/**
 * Color-coded status badge: animated dot + label.
 * Blue = upcoming, green = live, yellow = write-ups, red = finalized.
 */
export default function EventStatus({ status }: { status: string }) {
  return (
    <span className={"status status-" + status}>
      <span className="status-dot" aria-hidden="true" />
      {LABELS[status] ?? status}
    </span>
  );
}
