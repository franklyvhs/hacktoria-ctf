"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { adminCall } from "@/lib/adminApi";
import { DEFAULT_CONTENT, type ContentKey } from "@/lib/content";

export default function AdminPages() {
  const [supabase] = useState(() => createClient());
  const [contentKey, setContentKey] = useState<ContentKey>("home_hero_sub");
  const [contentBody, setContentBody] = useState("");
  const [contentDirty, setContentDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [messageOk, setMessageOk] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase.from("site_content").select("key, content");
    const rows = (data ?? []) as { key: string; content: string }[];
    const current = rows.find((r) => r.key === contentKey);
    setContentBody(current?.content ?? DEFAULT_CONTENT[contentKey].body);
    setContentDirty(false);
  }, [supabase, contentKey]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveContent() {
    const res = await adminCall({ action: "save_content", key: contentKey, content: contentBody });
    setMessageOk(!res.error);
    setMessage(res.error ?? "Content saved");
    if (!res.error) load();
  }

  return (
    <>
      <h2>Pages</h2>
      {message && <p className={messageOk ? "success" : "error"}>{message}</p>}
      <section className="card">
        <select value={contentKey} onChange={(e) => setContentKey(e.target.value as ContentKey)}>
          {(Object.keys(DEFAULT_CONTENT) as ContentKey[]).map((k) => (
            <option key={k} value={k}>
              {DEFAULT_CONTENT[k].label}
            </option>
          ))}
        </select>
        <p className="muted">
          {DEFAULT_CONTENT[contentKey].location} &middot; markdown supported (## headings, **bold**,
          - lists, [links](/events))
          {contentDirty ? " \u00b7 unsaved changes" : ""}
        </p>
        <textarea
          rows={12}
          value={contentBody}
          onChange={(e) => {
            setContentBody(e.target.value);
            setContentDirty(true);
          }}
        />
        <div className="form-row">
          <button onClick={saveContent}>Save content</button>
          <button
            className="ghost"
            onClick={() => {
              setContentBody(DEFAULT_CONTENT[contentKey].body);
              setContentDirty(true);
            }}
          >
            Reset to default text
          </button>
        </div>
      </section>
    </>
  );
}
