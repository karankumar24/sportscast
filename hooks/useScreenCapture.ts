"use client";

import { useState, useRef, useCallback } from "react";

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
    // Fix #5: track acquired stream outside try so catch can stop its tracks on failure
    let acquiredStream: MediaStream | null = null;

    try {
      setError(null);

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      acquiredStream = stream;

      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;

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
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      streamRef.current = stream;
      videoRef.current = video;
      canvasRef.current = canvas;

      stream.getVideoTracks()[0].onended = () => stopRef.current();

      setIsCapturing(true);
      return true;
    } catch (err) {
      // Fix #5: stop any acquired tracks so they don't leak
      acquiredStream?.getTracks().forEach((t) => t.stop());

      if (err instanceof DOMException && err.name === "NotAllowedError") {
        return false; // User cancelled picker — no error shown
      }
      setError(err instanceof Error ? err.message : "Screen capture failed");
      return false;
    }
  }, []);

  const getFrame = useCallback((): string | null => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas) return null;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
    if (video.videoWidth === 0) return null;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  }, []);

  return { isCapturing, error, startCapture, stopCapture, getFrame };
}
