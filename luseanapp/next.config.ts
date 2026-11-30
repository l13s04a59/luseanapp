import type { NextConfig } from "next";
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
