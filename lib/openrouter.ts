import OpenAI from "openai";

export const FREE_MODEL = "google/gemini-2.0-flash-exp:free";

export function createClient(apiKey: string): OpenAI {
  return new OpenAI({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey,
    dangerouslyAllowBrowser: true,
    defaultHeaders: {
      "HTTP-Referer": "https://sportscast.app",
      "X-Title": "Sportscast",
    },
  });
}

// Resize base64 PNG to max dimension before sending — saves tokens
export async function resizeFrame(
  base64: string,
  maxDim = 1024
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.8)); // JPEG cheaper than PNG
    };
    img.src = base64;
  });
}
