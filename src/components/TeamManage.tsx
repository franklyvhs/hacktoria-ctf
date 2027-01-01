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

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(invite);
      report("success", "Invite code copied.");
    } catch {
      report("error", "Could not copy; select the code and copy manually.");
    }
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
    // Convert in the browser to a 250x250 square WebP (center-cropped):
    // profile images are displayed at a few rem, so a small square is
    // plenty and keeps every page loading tiny images.
    const thumb = await makeThumb(file);
    if (!thumb) {
      report("error", "Could not process that image.");
      return;
    }
    const path = `teams/${team.id}/logo.webp`;
    const { error: upErr } = await supabase.storage
      .from("team-logos")
      .upload(path, thumb, { upsert: true });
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

  async function makeThumb(file: File): Promise<Blob | null> {
    try {
      const bitmap = await createImageBitmap(file);
      const size = 250; // square, center-cropped
      const scale = Math.max(size / bitmap.width, size / bitmap.height);
      const w = bitmap.width * scale;
      const h = bitmap.height * scale;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      canvas.getContext("2d")?.drawImage(
        bitmap,
        (size - w) / 2,
        (size - h) / 2,
        w,
        h
      );
      bitmap.close();
      return await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/webp", 0.85)
      );
    } catch {
      return null;
    }
  }

  return (
    <>
    <h2>Team admin</h2>
      <section className="card">
      <p>
        Invite code: <code>{invite}</code>{" "}
        <button className="ghost" onClick={copyInvite}>Copy</button>
        <button className="ghost" onClick={rotateInvite}>Rotate</button>
      </p>
      <div className="sub-section">
        <h3>Bio</h3>
        <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
        <button onClick={saveBio}>Save bio</button>
      </div>
      <div className="sub-section">
        <h3>Logo</h3>
        {logoPath && (
          <img
            src={logoPublicUrl(logoPath)}
            alt={`${team.name} logo`}
            className="logo-preview"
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
        <p className="muted small">
          PNG, JPEG or WebP, max 512 KB. Logos are scaled to a 250x250 square.
        </p>
        <button onClick={() => fileInput.current?.click()}>Upload logo</button>
      </div>
      {message && <p className={messageKind === "error" ? "error" : "success"}>{message}</p>}
    </section>
    </>
  );

  function logoPublicUrl(path: string) {
    return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/team-logos/${path}`;
  }
}
