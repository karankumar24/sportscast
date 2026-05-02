"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";

interface Props {
  /** Returns the latest captured frame as a JPEG/PNG data URI, or null if not ready. */
  getFrame: () => string | null;
  /** Latest commentary line to render in the lower third. */
  commentary: string;
  /** Disable the button when there is nothing meaningful to share yet. */
  disabled?: boolean;
}

const SHARE_W = 1920;
const SHARE_H = 1080;
const FRAME_FONT_STACK = `"Helvetica Neue", "Arial Black", system-ui, sans-serif`;

/**
 * Generate a 1920x1080 broadcast-style PNG: captured screen as backdrop,
 * red broadcast-style lower third with the commentary line, fake scorebug,
 * and "LIVE • SPORTSCAST" branding.
 *
 * Uses the system font stack — no web font fetch, no FOUT, no race.
 */
async function buildSharePng(
  frameDataUrl: string,
  commentary: string
): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = SHARE_W;
  canvas.height = SHARE_H;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Backdrop: captured frame, drawn cover-style so it fills 1920x1080.
  const img = await loadImage(frameDataUrl);
  drawCover(ctx, img, SHARE_W, SHARE_H);

  // Bottom vignette so the lower third reads cleanly.
  const vignette = ctx.createLinearGradient(0, SHARE_H * 0.55, 0, SHARE_H);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, SHARE_H * 0.55, SHARE_W, SHARE_H * 0.45);

  // Red lower third bar.
  const barX = 80;
  const barY = 820;
  const barW = SHARE_W - 160;
  const barH = 180;
  const grad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  grad.addColorStop(0, "#c8102e");
  grad.addColorStop(1, "#7a0a1c");
  ctx.fillStyle = grad;
  ctx.fillRect(barX, barY, barW, barH);
  // White accent stripe on the leading edge.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(barX, barY, 12, barH);

  // Commentary text (max 2 lines, capitalized for broadcast feel).
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "top";
  ctx.font = `900 56px ${FRAME_FONT_STACK}`;
  wrapText(
    ctx,
    commentary.toUpperCase().trim() || "SPORTSCAST",
    barX + 40,
    barY + 35,
    barW - 80,
    66,
    2
  );

  // Top-left scorebug.
  drawRoundedRect(ctx, 60, 60, 360, 90, 8, "rgba(10,10,10,0.92)");
  ctx.fillStyle = "#c8102e";
  ctx.fillRect(60, 60, 8, 90);
  ctx.font = `900 28px ${FRAME_FONT_STACK}`;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.fillText("WORK", 90, 75);
  ctx.fillText("FRIDAY", 90, 110);
  ctx.textAlign = "right";
  ctx.fillText("0", 400, 75);
  ctx.fillText("1", 400, 110);

  // Top-right branding.
  ctx.textAlign = "right";
  ctx.font = `900 24px ${FRAME_FONT_STACK}`;
  ctx.fillStyle = "#c8102e";
  ctx.fillText("LIVE • SPORTSCAST", SHARE_W - 60, 75);

  // Reset alignment so callers don't get surprised by leftover state.
  ctx.textAlign = "left";

  return new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    } catch {
      resolve(null);
    }
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Frame image failed to load"));
    img.src = src;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number
) {
  const srcRatio = img.width / img.height;
  const dstRatio = targetW / targetH;
  let dw = targetW;
  let dh = targetH;
  let dx = 0;
  let dy = 0;
  if (srcRatio > dstRatio) {
    dh = targetH;
    dw = dh * srcRatio;
    dx = (targetW - dw) / 2;
  } else {
    dw = targetW;
    dh = dw / srcRatio;
    dy = (targetH - dh) / 2;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineHeight: number,
  maxLines: number
) {
  const words = text.split(/\s+/).filter(Boolean);
  let line = "";
  let yy = y;
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      lineCount += 1;
      yy += lineHeight;
      if (lineCount >= maxLines - 1) {
        // Last allowed line: greedy-fit remaining words, ellipsize if overflow.
        let last = w;
        for (let j = i + 1; j < words.length; j++) {
          const candidate = `${last} ${words[j]}`;
          if (ctx.measureText(`${candidate}…`).width > maxW) break;
          last = candidate;
        }
        const final =
          ctx.measureText(last).width > maxW ? `${last.slice(0, -1)}…` : last;
        ctx.fillText(final, x, yy);
        return;
      }
      line = w;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, yy);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function ShareButton({ getFrame, commentary, disabled }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleShare = useCallback(async () => {
    if (busy || disabled) return;
    setError(null);
    setBusy(true);
    try {
      const frameUrl = getFrame();
      if (!frameUrl) {
        setError("No frame to share yet");
        return;
      }

      const blob = await buildSharePng(frameUrl, commentary);
      if (!blob) {
        setError("Could not build share image");
        return;
      }

      const file = new File([blob], `sportscast-${Date.now()}.png`, {
        type: "image/png",
      });

      // Try Web Share API for files first — that's what gets the iOS share sheet.
      // canShare must be checked with the actual files payload, not a URL.
      const canShareFiles =
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });

      if (canShareFiles && navigator.share) {
        try {
          await navigator.share({
            files: [file],
            title: "Sportscast moment",
          });
          return;
        } catch (err) {
          // Fall through to download on share cancel/failure.
          if ((err as Error).name !== "AbortError") {
            console.warn("[share] navigator.share failed, falling back:", err);
          }
        }
      }

      // Fallback: download the PNG.
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("[share] failed:", err);
      setError(err instanceof Error ? err.message : "Share failed");
    } finally {
      setBusy(false);
    }
  }, [busy, disabled, getFrame, commentary]);

  return (
    <div className="flex flex-col gap-1">
      <Button
        onClick={handleShare}
        disabled={disabled || busy}
        variant="outline"
        className="border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white"
      >
        {busy ? "Building..." : "Share Moment"}
      </Button>
      {error && (
        <span className="text-xs text-red-400 font-mono">{error}</span>
      )}
    </div>
  );
}
