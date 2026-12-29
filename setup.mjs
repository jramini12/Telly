// Installs, builds and starts Telly on Mac, Windows or Linux.
//   node setup.mjs            set up if needed, then start
//   node setup.mjs --rebuild  reinstall and rebuild first (after an update)
//   node setup.mjs --no-start set up only
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);

if (Number(process.versions.node.split(".")[0]) < 24) {
  console.error(`Telly needs Node 24 or newer. This is ${process.version}. Get the LTS version from https://nodejs.org`);
  process.exit(1);
}

const { packageManager } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function pnpm(command) {
  console.log(`\n> pnpm ${command}`);
  // One fixed string through the shell, because npx is a .cmd file on Windows.
  const done = spawnSync(`npx --yes ${packageManager} ${command}`, { cwd: root, stdio: "inherit", shell: true });
  if (done.status !== 0) {
    console.error(`\n"pnpm ${command}" failed. The reason is in the output above.`);
    process.exit(done.status ?? 1);
  }
}

const ready = existsSync(join(root, "node_modules")) && existsSync(join(root, ".next", "BUILD_ID"));
if (!ready || args.includes("--rebuild")) {
  pnpm("install --frozen-lockfile");
  pnpm("build");
}

if (args.includes("--no-start")) {
  console.log("\nSet up. Start it with: node setup.mjs");
} else {
  console.log("\nStarting Telly. Leave this window open while you play. Ctrl+C stops it.");
  const game = spawn(process.execPath, ["server/index.ts"], {
    cwd: root, stdio: "inherit", env: { ...process.env, NODE_ENV: "production" },
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => game.kill(signal));
  game.on("exit", (code) => process.exit(code ?? 0));
}
