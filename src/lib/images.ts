/**
 * Client-side image downscale for uploads: draws the image on a canvas at
 * most `maxWidth` wide and re-encodes as WebP, so write-up screenshots stay
 * small and consistent. Falls back to the original file when the browser
 * cannot decode or encode it.
 */
export async function downscaleImage(file: File, maxWidth: number): Promise<Blob> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read image"));
      el.src = bitmapUrl;
    });
    const scale = Math.min(1, maxWidth / img.naturalWidth);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", 0.85)
    );
    return blob ?? file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
