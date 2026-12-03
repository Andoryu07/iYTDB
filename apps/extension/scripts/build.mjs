// Bundles the extension for Chrome/Edge or Firefox (desktop & Android) with esbuild.
//   node scripts/build.mjs --browser=chrome|firefox [--watch] [--dev-app]
// --dev-app (implied by --watch) lets the extension sync with the app on localhost.
import * as esbuild from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  }),
);
const browser = args.browser ?? "chrome";
if (!["chrome", "firefox"].includes(browser)) throw new Error(`Unknown browser ${browser}`);
const outdir = join(root, "dist", browser);
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });

async function writeManifest() {
  const { outputFiles } = await esbuild.build({
    entryPoints: [join(root, "src/manifest.ts")],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  });
  const mod = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`);
  const manifest = mod.buildManifest(browser, pkg.version, { devApp: Boolean(args.watch || args["dev-app"]) });
  writeFileSync(join(outdir, "manifest.json"), JSON.stringify(manifest, null, 2));
}

const entryPoints = {
  background: join(root, "src/background.ts"),
  bridge: join(root, "src/content/bridge.ts"),
  content: join(root, "src/content/content.ts"),
  "app-bridge": join(root, "src/content/app-bridge.ts"),
  popup: join(root, "src/popup/popup.tsx"),
  dashboard: join(root, "src/dashboard/dashboard.tsx"),
};

const options = {
  entryPoints,
  outdir,
  bundle: true,
  format: "iife",
  target: browser === "firefox" ? ["firefox128"] : ["chrome111"],
  jsx: "automatic",
  sourcemap: args.watch ? "inline" : false,
  minify: !args.watch,
  define: {
    "process.env.NODE_ENV": JSON.stringify(args.watch ? "development" : "production"),
    __BROWSER__: JSON.stringify(browser),
  },
  loader: { ".png": "file", ".svg": "file", ".woff2": "file", ".woff": "file" },
  logLevel: "info",
};

cpSync(join(root, "static"), outdir, { recursive: true });
await writeManifest();

if (args.watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log(`Watching for changes (dist/${browser})…`);
} else {
  await esbuild.build(options);
  console.log(`Built dist/${browser}`);
}
