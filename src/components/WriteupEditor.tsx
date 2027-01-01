"use client";

import { useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Markdown from "@/components/Markdown";
import { downscaleImage } from "@/lib/images";

const MAX_IMAGES = 10;

/**
 * Markdown editor for player write-ups: formatting toolbar, preview toggle
 * and inline image uploads. Images are downscaled to 1200px WebP client-side
 * and stored in the private writeups bucket; the markdown references them
 * through /api/writeup-file so the URLs never expire.
 */
export default function WriteupEditor({
  value,
  onChange,
  uploadPath,
  rows = 8,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Storage folder for image uploads: {event_id}/{sub_team_id}/{challenge_id} */
  uploadPath: string;
  rows?: number;
}) {
  const [supabase] = useState(() => createClient());
  const [preview, setPreview] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [editorMsg, setEditorMsg] = useState("");
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const imageCount = useMemo(() => (value.match(/!\[/g) ?? []).length, [value]);

  function wrapSelection(before: string, after = "") {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next =
      value.slice(0, start) + before + value.slice(start, end) + after + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + before.length + (end - start);
      el.setSelectionRange(pos, pos);
    });
  }

  function prefixLines(prefix: string) {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const chunk = value.slice(lineStart, end);
    const next =
      value.slice(0, lineStart) +
      chunk.split("\n").map((l) => prefix + l).join("\n") +
      value.slice(end);
    onChange(next);
  }

  async function addImage(file: File | undefined) {
    if (!file) return;
    if (imageCount >= MAX_IMAGES) {
      setEditorMsg("Max " + MAX_IMAGES + " images per write-up.");
      return;
    }
    setImgBusy(true);
    setEditorMsg("");
    try {
      const blob = await downscaleImage(file, 1200);
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[^\w.\-]+/g, "_");
      const name = Date.now() + "-" + (base || "image") + ".webp";
      const path = uploadPath + "/" + name;
      const { error } = await supabase.storage.from("writeups").upload(path, blob, {
        contentType: "image/webp",
        upsert: true,
      });
      if (error) {
        setEditorMsg(error.message);
        return;
      }
      wrapSelection("\n![image](/api/writeup-file/" + path + ")\n");
    } finally {
      setImgBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="writeup-editor">
      <div className="editor-toolbar">
        <button type="button" className="ghost" title="Heading" onClick={() => prefixLines("## ")}>
          H
        </button>
        <button type="button" className="ghost" title="Bold" onClick={() => wrapSelection("**", "**")}>
          B
        </button>
        <button type="button" className="ghost" title="Italic" onClick={() => wrapSelection("*", "*")}>
          I
        </button>
        <button type="button" className="ghost" title="Inline code" onClick={() => wrapSelection("`", "`")}>
          {"</>"}
        </button>
        <button type="button" className="ghost" title="List item" onClick={() => prefixLines("- ")}>
          &bull;
        </button>
        <button
          type="button"
          className="ghost"
          title="Link"
          onClick={() => wrapSelection("[", "](https://)")}
        >
          Link
        </button>
        <button
          type="button"
          className="ghost"
          disabled={imgBusy}
          onClick={() => fileRef.current?.click()}
        >
          {imgBusy ? "Uploading..." : "Image"}
        </button>
        <span className="muted editor-counter">
          {imageCount}/{MAX_IMAGES} images
        </span>
        <button type="button" className="ghost" onClick={() => setPreview(!preview)}>
          {preview ? "Edit" : "Preview"}
        </button>
      </div>
      {preview ? (
        <div className="editor-preview">
          {value.trim() ? (
            <Markdown text={value} />
          ) : (
            <p className="muted">Nothing to preview yet.</p>
          )}
        </div>
      ) : (
        <textarea
          ref={ref}
          rows={rows}
          placeholder="How did you solve it? Markdown is supported: ## headings, **bold**, lists, links and images."
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => addImage(e.target.files?.[0])}
      />
      {editorMsg && <p className="muted">{editorMsg}</p>}
    </div>
  );
}
