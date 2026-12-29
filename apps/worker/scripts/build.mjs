import { build } from "esbuild";

// Воркер собирается в один ESM-файл: workspace-пакеты экспортируют .ts, а Node не резолвит их импорты без расширений.
await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  outfile: "dist/main.mjs",
  external: ["pg-native"],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: "info",
});

// Separate opt-in QA command, never invoked by the running worker.
await build({
  entryPoints: ["src/qa-ai.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  outfile: "dist/qa-ai.mjs",
  logLevel: "info",
});

// Internal one-shot command, shipped alongside the worker but not started by it.
await build({
  entryPoints: ["../../packages/db/scripts/receipt-sync.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  outfile: "dist/receipt-sync.mjs",
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: "info",
});
