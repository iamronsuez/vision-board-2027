// Writes .env.local from the running local Supabase stack (`pnpm db:start` first).
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const env = Object.fromEntries(
  execSync("supabase status -o env", { encoding: "utf8" })
    .split("\n")
    .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const url = env.API_URL;
const key = env.PUBLISHABLE_KEY || env.ANON_KEY;
if (!url || !key) throw new Error("Local Supabase not running? Run `pnpm db:start`.");
writeFileSync(".env.local", `NEXT_PUBLIC_SUPABASE_URL=${url}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${key}\n`);
console.log(`.env.local -> ${url}`);
