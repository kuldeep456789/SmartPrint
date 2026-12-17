import { spawn } from "node:child_process";

const procs = [
  spawn("npm", ["--workspace=@smartprint/backend", "run", "start:dev"], {
    stdio: "inherit",
    shell: true,
  }),
  spawn("npm", ["--workspace=@smartprint/frontend", "run", "dev"], {
    stdio: "inherit",
    shell: true,
  }),
];

function shutdown() {
  for (const proc of procs) {
    proc.kill("SIGTERM");
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
