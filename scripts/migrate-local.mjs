import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
const base = [
  "--import",
  "./scripts/sites-env.mjs",
  "./node_modules/wrangler/bin/wrangler.js",
  "d1",
  "execute",
  "DB",
  "--local",
  "--config",
  "dist/server/wrangler.json",
  "--persist-to",
  ".wrangler/state",
];
function execute(args, capture = false) {
  const r = spawnSync(process.execPath, [...base, ...args], {
    stdio: capture ? "pipe" : "inherit",
    encoding: "utf8",
  });
  if (r.status !== 0) {
    if (capture) process.stderr.write(r.stderr || r.stdout);
    process.exit(r.status || 1);
  }
  return r.stdout;
}
execute([
  "--command",
  "CREATE TABLE IF NOT EXISTS teleflow_local_migrations (name TEXT PRIMARY KEY)",
]);
const applied = JSON.parse(
  execute(
    ["--command", "SELECT name FROM teleflow_local_migrations", "--json"],
    true,
  ),
)[0].results.map((r) => r.name);
for (const name of readdirSync("drizzle")
  .filter((f) => /^\d+_[a-z_]+\.sql$/.test(f))
  .sort())
  if (!applied.includes(name)) {
    execute(["--file", `drizzle/${name}`]);
    execute([
      "--command",
      `INSERT INTO teleflow_local_migrations (name) VALUES ('${name}')`,
    ]);
  }
console.log("Local Teleflow database is ready.");
