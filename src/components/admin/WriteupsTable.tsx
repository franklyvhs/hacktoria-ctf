"use client";

import { Fragment, useState } from "react";
import Markdown from "@/components/Markdown";

export type WriteUpRow = {
  id: string;
  sub_team_id: string;
  challenge_id: string;
  content: string | null;
  file_path: string | null;
  grade: string | null;
  bonus_points: number;
  event_id: string;
  sub_team_name: string;
  team_name: string | null;
};

type Props = {
  writeups: WriteUpRow[];
  challengeTitles: Record<string, string>;
  eventNames?: Record<string, string>;
  bonuses: Record<string, { okay: number; decent: number; perfect: number }>;
  showEvent?: boolean;
  onGrade: (w: WriteUpRow, grade: string, bonus: number, label: string) => void;
  onDownload: (w: WriteUpRow) => void;
};

/** Write-up grading table, shared by the event page and the write-ups page. */
export default function WriteupsTable({
  writeups,
  challengeTitles,
  eventNames,
  bonuses,
  showEvent,
  onGrade,
  onDownload,
}: Props) {
  const [openWriteup, setOpenWriteup] = useState<string | null>(null);

  if (!writeups.length) {
    return <p className="muted">No write-ups here yet.</p>;
  }

  return (
    <table className="scoreboard">
      <thead>
        <tr>
          <th>Team</th>
          {showEvent && <th>Event</th>}
          <th>Challenge</th>
          <th>Grade</th>
          <th className="cell-right">Score</th>
        </tr>
      </thead>
      <tbody>
        {writeups.map((w) => {
          const b = bonuses[w.event_id] ?? { okay: 25, decent: 50, perfect: 100 };
          const cols = showEvent ? 5 : 4;
          return (
            <Fragment key={w.id}>
              <tr>
                <td>{w.team_name ? w.team_name + " / " + w.sub_team_name : w.sub_team_name}</td>
                {showEvent && <td>{eventNames?.[w.event_id] ?? ""}</td>}
                <td>{challengeTitles[w.challenge_id] ?? w.challenge_id.slice(0, 8)}</td>
                <td>
                  {w.grade ? (
                    w.grade + " (+" + w.bonus_points + ")"
                  ) : (
                    <span className="muted">waiting</span>
                  )}
                </td>
                <td>
                  <div className="writeup-actions">
                    {w.file_path && (
                      <button className="ghost" onClick={() => onDownload(w)}>
                        Attachment
                      </button>
                    )}
                    <button
                      className="ghost"
                      onClick={() => setOpenWriteup(openWriteup === w.id ? null : w.id)}
                    >
                      {openWriteup === w.id ? "Hide" : "View"}
                    </button>
                    {!w.grade && (
                      <>
                        <button className="ghost" onClick={() => onGrade(w, "okay", b.okay, "Okay")}>
                          Okay +{b.okay}
                        </button>
                        <button className="ghost" onClick={() => onGrade(w, "decent", b.decent, "Decent")}>
                          Decent +{b.decent}
                        </button>
                        <button className="ghost" onClick={() => onGrade(w, "perfect", b.perfect, "Perfect")}>
                          Perfect +{b.perfect}
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
              {openWriteup === w.id && (
                <tr>
                  <td colSpan={cols}>
                    <Markdown text={w.content ?? ""} />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
