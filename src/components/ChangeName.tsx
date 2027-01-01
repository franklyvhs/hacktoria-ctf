"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * The logged-in user's own entry in their team's member list: shows the
 * display name with a small "change name" link that expands into an
 * input. Updates their own profile row (RLS: edit own profile).
 */
export default function ChangeName({ current }: { current: string }) {
  const supabase = createClient();
  const [shown, setShown] = useState(current);
  const [name, setName] = useState(current);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) { setMessage("Name can't be empty."); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setMessage("Not logged in."); return; }
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: trimmed })
      .eq("id", user.id);
    if (error) { setMessage(error.message); return; }
    setShown(trimmed);
    setEditing(false);
    setMessage("");
  }

  if (editing) {
    return (
      <span className="name-edit-row">
        <input
          value={name}
          maxLength={32}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") save(); }}
        />
        <button onClick={save}>Save</button>
        <button className="ghost" onClick={() => { setEditing(false); setMessage(""); }}>
          Cancel
        </button>
        {message && <span className="error">{message}</span>}
      </span>
    );
  }

  return (
    <span>
      <strong>{shown}</strong>{" "}
      <button className="ghost name-edit" onClick={() => { setName(shown); setEditing(true); }}>
        change name
      </button>
      {message && <span className="error">{message}</span>}
    </span>
  );
}