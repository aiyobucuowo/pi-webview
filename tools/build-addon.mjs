// Assembles the standalone package (`piw`): bridge + CLIs + built web UI.

import { build } from "esbuild";
import { chmodSync, cpSync, mkdirSync, existsSync, rmSync } from "node:fs";

if (!existsSync("dist/web/index.html")) {
  console.error("built UI missing: run `pnpm build` first");
  process.exit(1);
}

// Rebuild the distributable directory from scratch so removed or renamed
// bundles can never leak into tarballs from an earlier local build.
rmSync("packages/pi-webview/dist", { recursive: true, force: true });
mkdirSync("packages/pi-webview/dist", { recursive: true });
cpSync("CHANGELOG.md", "packages/pi-webview/CHANGELOG.md");
cpSync("LICENSE", "packages/pi-webview/LICENSE");

// standalone bridge (serves the UI and talks to pi --mode rpc).
// CJS output: `ws` is CJS and does not bundle into pure ESM (dynamic require).
await build({
  entryPoints: ["src/bridge/index.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: "packages/pi-webview/dist/bridge.cjs",
  logLevel: "info",
});

// `piw` CLI (npm bin): shebang in the banner because esbuild does not preserve it
await build({
  entryPoints: ["src/bridge/piw.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: "packages/pi-webview/dist/piw.js",
  banner: { js: "#!/usr/bin/env node" },
  logLevel: "info",
});
// `piw-public` CLI: cross-platform public-binding launcher with terminal QR code.
await build({
  entryPoints: ["scripts/piw-public.mjs"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: "packages/pi-webview/dist/piw-public.js",
  logLevel: "info",
});
// The local development install points directly at these files. A clean rebuild
// creates them as 0644, while npm normally applies executable mode to package bins.
chmodSync("packages/pi-webview/dist/piw.js", 0o755);
chmodSync("packages/pi-webview/dist/piw-public.js", 0o755);

rmSync("packages/pi-webview/dist/web", { recursive: true, force: true });
cpSync("dist/web", "packages/pi-webview/dist/web", { recursive: true });
cpSync(
  "src/bridge/pi-helper-extension.mjs",
  "packages/pi-webview/dist/pi-helper-extension.mjs",
);

console.log("✓ package assemblato → packages/pi-webview/");
