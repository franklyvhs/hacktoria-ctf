"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Team = {
  id: string;
  slug: string;
  name: string;
  count: number;
  logoUrl: string | null;
};

/**
 * Directory grid of all teams. The logged-in viewer's own team is
 * visually highlighted.
 */
export default function TeamDirectory({ teams }: { teams: Team[] }) {
  const [supabase] = useState(() => createClient());
  const [myTeamId, setMyTeamId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const { data } = await supabase
        .from("team_members")
        .select("team_id")
        .eq("user_id", user.id)
        .limit(1);
      setMyTeamId((data ?? [])[0]?.team_id ?? null);
    });
  }, [supabase]);

  // The viewer's own team always comes first; the rest keep name order.
  const ordered = [...teams].sort((a, b) =>
    (b.id === myTeamId ? 1 : 0) - (a.id === myTeamId ? 1 : 0)
  );

  return (
    <div className="team-grid">
      {ordered.map((t) => (
        <a
          key={t.id}
          href={`/teams/${t.slug}`}
          className={"card team-card" + (t.id === myTeamId ? " team-card-mine" : "")}
        >
          {t.logoUrl ? (
            <img src={t.logoUrl} alt={`${t.name} logo`} className="team-logo" />
          ) : (
            <span className="team-avatar">{String(t.name).slice(0, 2).toUpperCase()}</span>
          )}
          <span>
            <strong>{t.name}</strong>
            {t.id === myTeamId && <span className="badge badge-mine">your team</span>}
            <span className="muted team-card-meta">
              {t.count} member{t.count === 1 ? "" : "s"}
            </span>
          </span>
        </a>
      ))}
      {!teams.length && <p className="muted">No teams yet. Yours could be the first.</p>}
    </div>
  );
}