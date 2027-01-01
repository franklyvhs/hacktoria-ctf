const STEPS: { key: string; label: string }[] = [
  { key: "draft", label: "upcoming" },
  { key: "live", label: "live" },
  { key: "writeups", label: "write-ups" },
  { key: "finalized", label: "finalized" },
];

/**
 * Public stage flow: upcoming -> live -> write-ups -> finalized.
 * Mirrors the admin "Run this event" progression, but read-only:
 * every stage keeps its status-guide color, the current stage is
 * highlighted (full color + glow) and the others dimmed.
 */
export default function EventFlow({ status }: { status: string }) {
  const now = Math.max(
    0,
    STEPS.findIndex((s) => s.key === status)
  );
  return (
    <div className="status-progress event-flow">
      {STEPS.map((s, i) => (
        <span key={s.key} style={{ display: "inline-flex", alignItems: "center", gap: "1.1rem" }}>
          {i > 0 && <span className="prog-arrow">{"\u2192"}</span>}
          <span
            className={
              "prog-step step-" + s.key + (i === now ? " is-now" : i < now ? " is-done" : "")
            }
            aria-current={i === now ? "step" : undefined}
          >
            {s.label}
          </span>
        </span>
      ))}
    </div>
  );
}
