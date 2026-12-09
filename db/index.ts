import { env } from "cloudflare:workers";
export function getDb(): D1Database {
  if (!env.DB) throw new Error("Remote service is not configured.");
  return env.DB;
}
