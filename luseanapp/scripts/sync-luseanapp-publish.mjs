#!/usr/bin/env node
/**
 * Refresh luseanapp/ publish-only tree from repo root.
 * Keeps nested next.config.ts (outputFileTracingRoot) and PUBLISH.md.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dest = path.join(root, "luseanapp");

const SKIP = new Set([
  "node_modules",
  ".next",
  ".git",
  "luseanapp",
  ".env",
  ".env.local",
  ".env.development.local",
  ".env.production.local",
]);

const NESTED_NEXT_CONFIG = `import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Nested under repo root: keep tracing/eslint rooted on this folder, not parent.
  outputFileTracingRoot: appRoot,
  eslint: { ignoreDuringBuilds: true },
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // cursor/identity.ts (and identity.dev.ts) import sibling modules with a .js
  // extension (Node ESM style). Webpack production builds need the alias so
  // those resolve to the .ts sources without editing the locked identity helper.
  webpack: (config) => {
    config.resolve = config.resolve ?? {};
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".ts", ".tsx", ".js", ".jsx"],
    };
    return config;
  },
};

export default nextConfig;
`;

const PUBLISH_MD = `# Cursor Apps publish root

This folder is a **publish-only copy** of the LuseanApp Next.js tree so Cursor can bind a separate app slug (\`luseanapp\`) from the repo root app (\`sfraga-advocacia\`).

Source of truth remains the repository root. Refresh before republishing:

\`\`\`bash
node scripts/sync-luseanapp-publish.mjs
\`\`\`
`;

function copyTree(fromDir, toDir) {
  mkdirSync(toDir, { recursive: true });
  for (const name of readdirSync(fromDir)) {
    if (SKIP.has(name)) continue;
    const src = path.join(fromDir, name);
    const out = path.join(toDir, name);
    if (statSync(src).isDirectory()) {
      copyTree(src, out);
    } else {
      cpSync(src, out);
    }
  }
}

const publishMdBackup = existsSync(path.join(dest, "PUBLISH.md"))
  ? readFileSync(path.join(dest, "PUBLISH.md"), "utf8")
  : PUBLISH_MD;

rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
copyTree(root, dest);
writeFileSync(path.join(dest, "next.config.ts"), NESTED_NEXT_CONFIG);
writeFileSync(
  path.join(dest, "PUBLISH.md"),
  publishMdBackup.includes("sync-luseanapp-publish") ? publishMdBackup : PUBLISH_MD,
);

console.info(`[sync-luseanapp-publish] refreshed ${dest}`);
