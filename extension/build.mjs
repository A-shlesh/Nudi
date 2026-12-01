// Build script: bundles the TypeScript files with esbuild and copies the
// static files (manifest, popup page) into extension/dist/.
// Load extension/dist/ in Chrome with "Load unpacked".
//
// Usage:  node build.mjs          (build once)
//         node build.mjs --watch  (rebuild on every save)
// It prints which backend it was built for.

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as esbuild from "esbuild";

const watch = process.argv.includes("--watch");
const localBackendUrl = "http://localhost:8787";
// Which backend the extension talks to: NUDI_BACKEND_URL if set, else the URL saved in
// backend-url.txt (one line, not committed), else the laptop backend.
const savedUrl = existsSync("backend-url.txt") ? readFileSync("backend-url.txt", "utf8").trim() : "";
const backendUrl = (process.env.NUDI_BACKEND_URL?.trim() || savedUrl).replace(/\/$/, "") || localBackendUrl;
const apiGatewayUrl = /^https:\/\/[a-z0-9]+\.execute-api\.(ap-south-1|ap-southeast-2)\.amazonaws\.com$/;
if (backendUrl !== localBackendUrl && !apiGatewayUrl.test(backendUrl)) {
  throw new Error("Set NUDI_BACKEND_URL (or backend-url.txt) to http://localhost:8787 or the Mumbai or Sydney API Gateway ApiUrl from SAM.");
}

mkdirSync("dist/fonts", { recursive: true });
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
if (backendUrl !== localBackendUrl) {
  manifest.host_permissions.push(`${backendUrl}/*`);
}
writeFileSync("dist/manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);
cpSync("public", "dist", { recursive: true });

// Atkinson Hyperlegible: a free font made by the Braille Institute for
// people with low vision. We ship it inside the extension.
const fontFolder = "node_modules/@fontsource/atkinson-hyperlegible/files";
for (const weight of ["400", "700"]) {
  cpSync(`${fontFolder}/atkinson-hyperlegible-latin-${weight}-normal.woff2`, `dist/fonts/atkinson-${weight}.woff2`);
}

const options = {
  // One output file per entry point: name in dist -> source file.
  entryPoints: {
    content: "src/content.ts",
    background: "src/background.ts",
    sidepanel: "src/sidepanel.ts",
    "mic-permission": "src/micPermission.ts",
  },
  outdir: "dist",
  bundle: true,
  define: { NUDI_BACKEND_URL: JSON.stringify(backendUrl) },
  format: "iife", // plain scripts: content scripts cannot use ES modules
  target: "chrome120",
  logLevel: "info",
};

if (watch) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  await esbuild.build(options);
}
console.log(`Backend: ${backendUrl}`);
