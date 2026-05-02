// Client-side frame utilities — no API keys, no server imports

const MAX_DIM = 1024;
const JPEG_QUALITY = 0.8;

/**
 * Resize a base64 data URI image to at most MAX_DIM on its longest side.
 * Returns a JPEG data URI. Rejects if the image fails to load.
 */
export function resizeFrame(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!dataUrl || !dataUrl.startsWith("data:image")) {
      reject(new Error("Invalid frame data"));
      return;
    }

    const img = new Image();

    img.onerror = () => reject(new Error("Frame image failed to load"));

    img.onload = () => {
      const { width, height } = img;

      if (width === 0 || height === 0) {
        reject(new Error("Frame has zero dimensions"));
        return;
      }

      const scale = Math.min(1, MAX_DIM / Math.max(width, height));
      const w = Math.round(width * scale);
      const h = Math.round(height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas 2D context unavailable"));
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
    };

    img.src = dataUrl;
  });
}
