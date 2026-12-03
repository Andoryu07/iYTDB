// Starts `vite preview` on port 4173, runs the given e2e script, then stops the server.
import { spawn } from "node:child_process";

const script = process.argv[2];
// Own process group, so stopping it also stops the vite process npx starts.
const server = spawn("npx", ["vite", "preview", "--port", "4173", "--strictPort"], { stdio: ["ignore", "pipe", "inherit"], detached: true });
await new Promise((resolve) => server.stdout.on("data", (d) => String(d).includes("4173") && resolve()));
const test = spawn(process.execPath, [script], { stdio: "inherit" });
const code = await new Promise((resolve) => test.on("exit", resolve));
process.kill(-server.pid, "SIGTERM");
process.exit(code ?? 1);
