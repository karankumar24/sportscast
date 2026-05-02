// Single source of truth: server has a usable API key if ANY provider key is set.
// Must stay in sync with buildProviderChain() in app/api/commentary/route.ts.
export async function GET() {
  return Response.json({
    hasServerKey: !!(
      process.env.TOGETHER_API_KEY ||
      process.env.NVIDIA_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.GROQ_API_KEY ||
      process.env.OPENROUTER_API_KEY
    ),
  });
}
