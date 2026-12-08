"use client";

import { useState, useRef, useCallback } from "react";

interface FrameOptions {
  /** Longest-edge cap in pixels. Default 1024. */
  maxDim?: number;
  /** JPEG quality 0..1. Default 0.6 — keeps dense screenshots under the 512KB API cap. */
  quality?: number;
}

const DEFAULT_MAX_DIM = 1024;
const DEFAULT_QUALITY = 0.6;

// Map DOMException names from getDisplayMedia to actionable user copy.
// Returning `null` means "silent — don't show a toast" (used for the
// expected user-cancelled-picker case).
// Spec: https://w3c.github.io/mediacapture-screen-share/#dom-mediadevices-getdisplaymedia
export function mapDisplayMediaError(err: unknown): string | null {
  const name = err instanceof DOMException ? err.name : (err as Error)?.name;
  switch (name) {
    case "NotAllowedError":
      return null;
    case "NotFoundError":
      return "No screen available to share. Open the window or tab you want to broadcast and try again.";
    case "NotReadableError":
      return "Screen unavailable. Another app may be capturing it; close it and retry.";
    case "AbortError":
      return "Screen share was cancelled. Click Go Live to try again.";
    case "OverconstrainedError":
      return "Browser couldn't capture this screen format. Try sharing a single window instead.";
    case "NotSupportedError":
    case "TypeError":
      return "Screen sharing isn't supported in this browser. Use Chrome, Edge, or Firefox on desktop.";
    case "SecurityError":
      return "Screen share blocked by browser security. Make sure the page is loaded over HTTPS or localhost.";
    default:
      return err instanceof Error && err.message
        ? `Screen capture failed: ${err.message}`
        : "Screen capture failed.";
  }
}

export function useScreenCapture() {
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stopRef = useRef<() => void>(() => {});

  const stopCapture = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    videoRef.current?.pause();
    streamRef.current = null;
    videoRef.current = null;
    canvasRef.current = null;
    setIsCapturing(false);
  }, []);

  stopRef.current = stopCapture;

  const startCapture = useCallback(async (): Promise<boolean> => {
    try {
      setError(null);

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      // Codex round-2 P1: assign streamRef IMMEDIATELY after grant, before
      // any further awaits. Otherwise a stop/change/unmount fired during
      // video.play() would have no stream to stop, leaving the granted
      // tracks recording until video.play() resolves or 10s timeout.
      streamRef.current = stream;

      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      videoRef.current = video;

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Video start timed out")),
          10_000
        );
        video.onplaying = () => { clearTimeout(timeout); resolve(); };
        video.onerror = () => { clearTimeout(timeout); reject(new Error("Video element error")); };
        video.play().catch(reject);
      });

      if (video.videoWidth === 0 || video.videoHeight === 0) {
        throw new Error("Could not read screen dimensions");
      }

      const canvas = document.createElement("canvas");
      // Sized lazily on first getFrame() call so we don't pre-allocate full-res memory.
      canvas.width = 1;
      canvas.height = 1;
      canvasRef.current = canvas;

      stream.getVideoTracks()[0].onended = () => stopRef.current();

      setIsCapturing(true);
      return true;
    } catch (err) {
      // Tear down whatever was assigned. stopCapture is idempotent — safe
      // to call even if streamRef wasn't set (early grant failure).
      stopCapture();
      const mapped = mapDisplayMediaError(err);
      if (mapped !== null) setError(mapped);
      return false;
    }
  }, [stopCapture]);

  /**
   * Capture one frame as a JPEG data URI, resized to fit within maxDim
   * on its longest edge. Returns null if the video is not yet decodable.
   */
  const getFrame = useCallback(
    (opts: FrameOptions = {}): string | null => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (!video || !canvas) return null;
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
      if (video.videoWidth === 0 || video.videoHeight === 0) return null;

      const maxDim = opts.maxDim ?? DEFAULT_MAX_DIM;
      const quality = opts.quality ?? DEFAULT_QUALITY;

      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.max(1, Math.round(video.videoWidth * scale));
      const h = Math.max(1, Math.round(video.videoHeight * scale));

      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      ctx.drawImage(video, 0, 0, w, h);
      return canvas.toDataURL("image/jpeg", quality);
    },
    []
  );

  /**
   * Wait for the video to have a decodable first frame, up to timeoutMs.
   * Returns true once a frame can be captured, false on timeout.
   */
  const waitForFrame = useCallback(
    async (timeoutMs = 2000): Promise<boolean> => {
      const start = performance.now();
      while (performance.now() - start < timeoutMs) {
        const v = videoRef.current;
        if (
          v &&
          v.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          v.videoWidth > 0 &&
          v.videoHeight > 0
        ) {
          return true;
        }
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
        );
      }
      return false;
    },
    []
  );

  return { isCapturing, error, startCapture, stopCapture, getFrame, waitForFrame };
}
