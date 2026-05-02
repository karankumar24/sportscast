"use client";

import { useState, useRef, useCallback } from "react";

export function useScreenCapture() {
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const startCapture = useCallback(async (): Promise<boolean> => {
    try {
      setError(null);

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;

      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => {
          video.play().then(resolve).catch(reject);
        };
        video.onerror = reject;
      });

      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      streamRef.current = stream;
      videoRef.current = video;
      canvasRef.current = canvas;

      // When user stops via browser UI
      stream.getVideoTracks()[0].onended = () => {
        stopCapture();
      };

      setIsCapturing(true);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Screen capture failed";
      setError(msg);
      return false;
    }
  }, []);

  const stopCapture = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    videoRef.current?.pause();
    streamRef.current = null;
    videoRef.current = null;
    canvasRef.current = null;
    setIsCapturing(false);
  }, []);

  const getFrame = useCallback((): string | null => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return null;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  }, []);

  return { isCapturing, error, startCapture, stopCapture, getFrame };
}
