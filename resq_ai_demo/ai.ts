// Isolated prototype caller. The application integration is backend/src/integrations/facultyModel.ts.
// Only Express talks to MySQL. Python only receives inputs and returns suggestions.
const AI_URL = process.env.AI_URL ?? "http://localhost:8001";

async function callAi(path: string, body: unknown, timeoutMs = 5000) {
  try {
    const res = await fetch(`${AI_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null; // AI down or slow: continue without a suggestion
  }
}

// Model 1: call AFTER the report is saved. Photo as base64 without "data:" prefix.
export const checkReport = (report: unknown, recent: unknown[], imageBase64?: string, recentImageHashes: string[] = []) =>
  callAi("/ground", { report, recent, image_base64: imageBase64, recentImageHashes }, 60000);

// Model 2: synthetic normalized fixtures. Use the Python OpenAPI schema for field types.
export const assessWeather = (fixture: unknown) => callAi("/weather-intel", fixture);

// Model 3 priority and candidate ranking are isolated synthetic exercises.
export const triageSos = (category: string, details?: string, people?: number) =>
  callAi("/triage", { category, details, people });
export const matchTeams = (input: unknown) => callAi("/match", input);

// Model 4: experimental RL route, A* baseline included in the answer.
export const recommendRoute = (start: string, goal: string, blocked: [string, string][] = []) =>
  callAi("/route-rl", { start, goal, blocked });
