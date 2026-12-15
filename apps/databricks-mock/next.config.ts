import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships a WASM binary + data bundle; keep it out of the bundler so Node loads it as-is.
  serverExternalPackages: ["@electric-sql/pglite"],
};
export default nextConfig;
