import OpenAI from "openai";
import { BROADCAST_SYSTEM_PROMPT, BROADCAST_USER_PROMPT } from "@/lib/prompts";
import {
  buildHistoryMessage,
  pickStatusFromFailures,
  type ProviderFailure,
  type ProviderFailureStatus,
} from "@/lib/commentary";

export const runtime = "nodejs";

// ─── Rate limiter ────────────────────────────────────────────────────────────
const ipBucket = new Map<string, { count: number; reset: number }>();
function checkRate(ip: string): boolean {
  const now = Date.now();
  const bucket = ipBucket.get(ip);
  if (!bucket || now >= bucket.reset) {
    ipBucket.set(ip, { count: 1, reset: now + 60_000 });
    return true;
  }
  if (bucket.count >= 20) return false;
  bucket.count++;
  return true;
}

// ─── Frame validation ────────────────────────────────────────────────────────
const ALLOWED_MIME = ["data:image/jpeg;base64,", "data:image/png;base64,"] as const;
function validateFrame(frame: string): string | null {
  if (!ALLOWED_MIME.some((m) => frame.startsWith(m)))
    return "Invalid image format — only JPEG and PNG accepted";
  if (frame.length > 512 * 1024)
    return "Frame too large — max 512 KB";
  return null;
}

// ─── Provider chain ──────────────────────────────────────────────────────────
// Tried in order; skip to next on 429. Add NVIDIA_API_KEY to .env.local for
// the most reliable free option (40 RPM, no card required, build.nvidia.com).
interface Provider { baseURL: string; apiKey: string; model: string; name: string }

function buildProviderChain(clientApiKey?: string): Provider[] {
  const chain: Provider[] = [];

  // 1. Together AI — $25 free credit (no card), ~10 RPM, OpenAI-compatible
  //    Get key: api.together.ai → sign up → API Keys
  if (process.env.TOGETHER_API_KEY) {
    chain.push({
      name: "together",
      baseURL: "https://api.together.xyz/v1",
      apiKey: process.env.TOGETHER_API_KEY,
      model: "meta-llama/Llama-3.2-11B-Vision-Instruct-Turbo",
    });
  }

  // 2. NVIDIA NIM — 40 RPM free forever, OpenAI-compatible (personal account)
  //    Get key: build.nvidia.com → sign in with personal account → generate API key
  if (process.env.NVIDIA_API_KEY) {
    chain.push({
      name: "nvidia",
      baseURL: "https://integrate.api.nvidia.com/v1",
      apiKey: process.env.NVIDIA_API_KEY,
      model: "meta/llama-3.2-11b-vision-instruct",
    });
  }

  // 3. Gemini 2.5 Flash Lite — 15 RPM / 1000 RPD free, aistudio.google.com
  //    NOTE: gemini-2.0-flash was RETIRED March 2026. Use 2.5-flash-lite.
  if (process.env.GEMINI_API_KEY) {
    chain.push({
      name: "gemini",
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite",
    });
  }

  // 4. Groq Llama 4 Scout vision — fast LPU inference, 30 RPM / 1000 RPD free.
  //    Model is "preview" upstream; override via GROQ_MODEL when Groq renames it.
  //    Get key: console.groq.com → API Keys.
  if (process.env.GROQ_API_KEY) {
    chain.push({
      name: "groq",
      baseURL: "https://api.groq.com/openai/v1",
      apiKey: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL ?? "meta-llama/llama-4-scout-17b-16e-instruct",
    });
  }

  // 5. OpenRouter — free tier (openrouter.ai/keys)
  if (process.env.OPENROUTER_API_KEY) {
    chain.push({
      name: "openrouter",
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL ?? "google/gemma-4-31b-it:free",
    });
  }

  // 6. Client-provided key (user pasted their own OpenRouter key in UI)
  if (clientApiKey) {
    chain.push({
      name: "client-openrouter",
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: clientApiKey,
      model: "google/gemma-4-31b-it:free",
    });
  }

  return chain;
}

function buildClient(p: Provider): OpenAI {
  return new OpenAI({
    baseURL: p.baseURL,
    apiKey: p.apiKey,
    defaultHeaders: p.name === "openrouter" || p.name === "client-openrouter"
      ? { "HTTP-Referer": "https://sportscast.app", "X-Title": "Sportscast" }
      : {},
  });
}

// ─── Route handler ───────────────────────────────────────────────────────────
export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      "local";
    if (!checkRate(ip)) {
      return Response.json({ error: "Rate limited" }, { status: 429 });
    }

    const { frame, textHistory, clientApiKey } = (await req.json()) as {
      frame: string;
      textHistory?: string[];
      clientApiKey?: string;
    };

    const frameErr = validateFrame(frame ?? "");
    if (frameErr) return Response.json({ error: frameErr }, { status: 400 });

    const chain = buildProviderChain(clientApiKey);
    if (chain.length === 0) {
      return Response.json(
        { error: "No API key configured. Add GEMINI_API_KEY to .env.local (free at aistudio.google.com) or NVIDIA_API_KEY (free at build.nvidia.com)" },
        { status: 401 }
      );
    }

    // Trust-boundary fix: BROADCAST_SYSTEM_PROMPT stays clean. Prior commentary
    // (untrusted — could echo on-screen attacker text) is injected as a
    // user-role <history> message, NOT concatenated into the system prompt.
    // The system prompt declares <screen> and <history> as untrusted DATA.
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: BROADCAST_SYSTEM_PROMPT },
    ];
    // buildHistoryMessage tolerates non-array input (returns null) and
    // sanitizes / size-caps internally. Codex P2 #5.
    const historyMsg = buildHistoryMessage(textHistory);
    if (historyMsg) {
      messages.push(historyMsg);
    }
    messages.push({
      role: "user",
      content: [
        { type: "image_url", image_url: { url: frame } },
        { type: "text", text: BROADCAST_USER_PROMPT },
      ],
    });

    // Try each provider in chain; fall through on ANY error (rate limit,
    // auth, bad model, network glitch). Track failures so we can map the
    // final response code accurately (no more 429-everything).
    const providerAC = new AbortController();
    req.signal.addEventListener("abort", () => providerAC.abort(), { once: true });

    let stream: Awaited<ReturnType<InstanceType<typeof OpenAI>["chat"]["completions"]["create"]>> | null = null;
    const failures: ProviderFailure[] = [];

    for (const provider of chain) {
      try {
        const client = buildClient(provider);
        stream = await client.chat.completions.create(
          { model: provider.model, messages, max_tokens: 150, stream: true },
          { signal: providerAC.signal }
        );
        break; // success — stop trying
      } catch (err) {
        const isAbort =
          (err as Error).name === "AbortError" ||
          (err instanceof OpenAI.APIError && !err.status &&
            err.message?.toLowerCase().includes("abort"));
        if (isAbort) return new Response(null, { status: 499 });

        if (err instanceof OpenAI.APIError) {
          const status: ProviderFailureStatus = err.status ?? "unknown";
          const reason = `[${status}] ${err.message}`;
          console.error(`[commentary] ${provider.name} ${reason}`);
          failures.push({ provider: provider.name, statusCode: status, reason });
          continue;
        }

        // Non-APIError (network failure, DNS, JSON parse, etc.) — was
        // previously fatal-to-chain. Now logged and skipped so the chain
        // stays resilient to one bad provider's domain going dark.
        const reason = (err as Error).message ?? String(err);
        console.error(`[commentary] ${provider.name} non-API error:`, reason);
        failures.push({ provider: provider.name, statusCode: "network", reason });
        continue;
      }
    }

    if (!stream) {
      // Codex P2 #3: do NOT return the failures array to the client. It
      // leaks provider names, model IDs, and quota/account details. Log
      // server-side, return only the picked status + generic error.
      const { status, error } = pickStatusFromFailures(failures);
      console.error("[commentary] chain exhausted:", JSON.stringify(failures));
      return Response.json({ error }, { status });
    }

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        let producedAnyText = false;
        try {
          for await (const chunk of stream!) {
            const text = chunk.choices[0]?.delta?.content ?? "";
            if (text) {
              producedAnyText = true;
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text })}\n\n`));
            }
          }
        } catch (err) {
          if ((err as Error).name !== "AbortError") {
            const raw = err instanceof Error ? err.message : "Stream error";
            // Tag mid-stream failures so the client can distinguish "never started"
            // from "broke half-way through" instead of seeing partial junk.
            const msg = producedAnyText
              ? `Provider failed mid-stream: ${raw}`
              : raw;
            console.error("[commentary] stream error:", msg);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`));
          }
        } finally {
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        }
      },
      cancel() { providerAC.abort(); },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Server error";
    console.error("[commentary] unhandled:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
