import path from "node:path";
export type Config = ReturnType<typeof readConfig>;
export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ENV === "production" && !env.APP_ORIGIN) throw new Error("Set APP_ORIGIN to the full URL used to open Meal Plan App.");
  const origin = new URL(env.APP_ORIGIN || "http://localhost:3131");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  const parts = origin.hostname.split(".").map(Number);
  const privateV4 = parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255) && (parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168));
  const allowedHttp = local || (privateV4 && env.ALLOW_INSECURE_HTTP === "true");
  if (origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password || !["http:", "https:"].includes(origin.protocol) || (origin.protocol === "http:" && !allowedHttp)) {
    throw new Error("APP_ORIGIN must be an HTTPS URL without a path. Private LAN HTTP requires ALLOW_INSECURE_HTTP=true and a private IPv4 address.");
  }
  const ollama = env.OLLAMA_BASE_URL ? new URL(env.OLLAMA_BASE_URL) : null;
  if (ollama && (!["http:", "https:"].includes(ollama.protocol) || ollama.username || ollama.password || ollama.search || ollama.hash)) throw new Error("OLLAMA_BASE_URL must be an HTTP(S) server address without credentials.");
  const port = Number(env.PORT || 3131);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be an integer from 1 to 65535.");
  return {
    origin: origin.origin,
    // Trust the explicit external URL, never untrusted forwarded headers.
    secure: origin.protocol === "https:",
    host: env.HOST || "127.0.0.1",
    port,
    dataDir: path.resolve(env.DATA_DIR || "data/kitchen"),
    clientDir: path.resolve(env.CLIENT_DIR || "dist/client"),
    ollamaUrl: ollama?.href.replace(/\/$/, "") || "",
    ollamaModel: env.OLLAMA_MODEL || "",
    aiTimeout: 180_000,
  };
}
