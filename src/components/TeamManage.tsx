"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Team = {
  id: string;
  name: string;
  bio: string;
  logo_path: string | null;
  invite_code: string;
};

const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_LOGO_BYTES = 512 * 1024;

/**
 * Admin-only panel on the team page: edit the bio, upload a team logo
 * (public bucket `team-logos`, path teams/{team_id}/logo.{ext}) and see
 * the invite code.
 */
export default function TeamManage({ team }: { team: Team }) {
  const supabase = createClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [bio, setBio] = useState(team.bio);
  const [invite, setInvite] = useState(team.invite_code);
  const [logoPath, setLogoPath] = useState(team.logo_path);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"error" | "success">("success");

  function report(kind: "error" | "success", text: string) {
    setMessageKind(kind);
    setMessage(text);
  }

  async function saveBio() {
    const { error } = await supabase.from("teams").update({ bio }).eq("id", team.id);
    if (error) { report("error", error.message); return; }
    report("success", "Bio saved.");
  }

  async function rotateInvite() {
    const { data, error } = await supabase.rpc("rotate_team_invite_code", {
      p_team: team.id,
    });
    if (error) { report("error", error.message); return; }
    setInvite(data as string);
    report("success", "New invite code generated. The old one no longer works.");
  }

  async function uploadLogo(file: File) {
    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      report("error", "Logo must be PNG, JPEG or WebP.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      report("error", "Logo must be under 512 KB.");
      return;
    }
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `teams/${team.id}/logo.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("team-logos")
      .upload(path, file, { upsert: true });
    if (upErr) { report("error", upErr.message); return; }
    // Remove a previous logo with a different extension.
    if (logoPath && logo_pathDifferent(logoPath, path)) {
      await supabase.storage.from("team-logos").remove([logoPath]);
    }
    const { error: dbErr } = await supabase
      .from("teams")
      .update({ logo_path: path })
      .eq("id", team.id);
    if (dbErr) { report("error", dbErr.message); return; }
    setLogoPath(path);
    report("success", "Logo uploaded.");
  }

  function logo_pathDifferent(oldPath: string, newPath: string) {
    return oldPath !== newPath;
  }

  return (
    <>
    <h2>Team admin</h2>
      <section className="card">
      <p>
        Invite code: <code>{invite}</code>{" "}
        <button className="ghost" onClick={rotateInvite}>Rotate</button>
      </p>
      <h3>Bio</h3>
      <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
      <div style={{ marginTop: "0.5rem" }}>
        <button onClick={saveBio}>Save bio</button>
      </div>
      <h3>Logo</h3>
      {logoPath && (
        <img
          src={logoPublicUrl(logoPath)}
          alt={`${team.name} logo`}
          style={{ maxHeight: "6rem", maxWidth: "12rem", display: "block", marginBottom: "0.5rem" }}
        />
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) uploadLogo(f);
          if (fileInput.current) fileInput.current.value = "";
        }}
      />
      <button className="ghost" onClick={() => fileInput.current?.click()}>
        Upload logo (PNG/JPEG/WebP, max 512 KB)
      </button>
      {message && <p className={messageKind === "error" ? "error" : "success"}>{message}</p>}
    </section>
    </>
  );

  function logoPublicUrl(path: string) {
    return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/team-logos/${path}`;
  }
}