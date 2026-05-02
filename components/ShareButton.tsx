"use client";

import { useCallback, useState } from "react";
import { toPng } from "html-to-image";
import { Button } from "@/components/ui/button";

interface Props {
  targetId: string;
  disabled?: boolean;
}

export function ShareButton({ targetId, disabled }: Props) {
  const [capturing, setCapturing] = useState(false);

  const capture = useCallback(async () => {
    const el = document.getElementById(targetId);
    if (!el) return;

    try {
      setCapturing(true);
      const dataUrl = await toPng(el, { cacheBust: true, quality: 1 });

      // Download
      const link = document.createElement("a");
      link.download = `sportscast-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();

      // Also try Web Share API if available
      if (navigator.share && navigator.canShare?.({ url: dataUrl })) {
        const blob = await fetch(dataUrl).then((r) => r.blob());
        const file = new File([blob], "sportscast.png", { type: "image/png" });
        await navigator.share({ files: [file], title: "Sportscast moment" });
      }
    } catch (err) {
      console.error("Share failed:", err);
    } finally {
      setCapturing(false);
    }
  }, [targetId]);

  return (
    <Button
      onClick={capture}
      disabled={disabled || capturing}
      variant="outline"
      className="border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white"
    >
      {capturing ? "Capturing..." : "Share Moment"}
    </Button>
  );
}
