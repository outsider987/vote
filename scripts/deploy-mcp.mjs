#!/usr/bin/env node
// Deploy the MCP server as the `vote-mcp` Worker, account from deploy/.env.
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflareEnv } from "./cloudflare-env.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync(join(root, "node_modules/.bin/wrangler"), ["deploy", "--config", join(root, "deploy/mcp/wrangler.jsonc")],
  { cwd: root, env: cloudflareEnv(root), stdio: "inherit" });
