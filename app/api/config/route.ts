// Fix #2: single source of truth for "server has an API key" — derived from actual env
// instead of relying on NEXT_PUBLIC_HAS_SERVER_KEY being kept in sync manually.
export async function GET() {
  return Response.json({
    hasServerKey: !!(process.env.GEMINI_API_KEY || process.env.OPENROUTER_API_KEY),
  });
}
