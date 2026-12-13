// Build Quartz with an optional deployment base URL.
// HEXWIKI_BASE_URL=wiki.example.com npm run build:local
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const configPath = path.join(root, "quartz.config.yaml");
const tempConfig = path.join(root, ".quartz.config.build.yaml");
let config = fs.readFileSync(configPath, "utf8");

if (process.env.HEXWIKI_BASE_URL) {
  const baseUrl = process.env.HEXWIKI_BASE_URL.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  config = config.replace(/^(\s*baseUrl:\s*).*$/m, `$1${baseUrl}`);
  fs.writeFileSync(tempConfig, config);
  console.log(`[build] baseUrl -> ${baseUrl}`);
}

const args = [
  "quartz/bootstrap-cli.mjs",
  "build",
  "--config",
  process.env.HEXWIKI_BASE_URL ? tempConfig : configPath,
  ...process.argv.slice(2),
];

const result = spawnSync(process.execPath, args, {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});

fs.rmSync(tempConfig, { force: true });
process.exit(result.status ?? 1);
