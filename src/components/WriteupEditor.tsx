"use client";

import { useMemo, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { downscaleImage } from "@/lib/images";

const MAX_IMAGES = 10;

/**
 * Markdown editor with formatting toolbar, preview toggle and inline image
 * uploads. Default mode is player write-ups: images are downscaled to 1200px
 * WebP client-side and posted to /api/writeup-upload, which stores them in
 * the private writeups bucket; the markdown references them through
 * /api/writeup-file so the URLs never expire.
 * With uploadEndpoint + imageMode="url" it works for any admin markdown field
 * (e.g. event briefings): the endpoint returns a public URL that is inserted
 * directly.
 */
export default function WriteupEditor({
  value,
  onChange,
  eventId = "",
  teamId = "",
  rows = 8,
  uploadEndpoint = "/api/writeup-upload",
  imageMode = "path",
  placeholder = "How did you solve it? Markdown is supported: ## headings, **bold**, lists, links and images.",
}: {
  value: string;
  onChange: (v: string) => void;
  /** Event the write-up belongs to (storage folder {event_id}/{team_id}) */
  eventId?: string;
  teamId?: string;
  rows?: number;
  /** Endpoint that accepts the multipart upload */
  uploadEndpoint?: string;
  /** "path": response { path } served via /api/writeup-file; "url": response { url } */
  imageMode?: "path" | "url";
  placeholder?: string;
}) {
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
      const form = new FormData();
      if (imageMode === "path") {
        form.set("event_id", eventId);
        form.set("team_id", teamId);
      }
      form.set("file", new File([blob], name, { type: "image/webp" }));
      const res = await fetch(uploadEndpoint, { method: "POST", body: form });
      let data: { path?: string; url?: string; error?: string } = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }
      if (!res.ok || (!data.path && !data.url)) {
        setEditorMsg(data.error ?? "Image upload failed.");
        return;
      }
      if (imageMode === "url" && data.url) {
        wrapSelection("\n![image](" + data.url + ")\n");
      } else if (data.path) {
        wrapSelection("\n![image](/api/writeup-file/" + data.path + ")\n");
      }
    } catch {
      setEditorMsg("Image upload failed.");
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
          placeholder={placeholder}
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
