import { spawnSync } from "node:child_process";
import path from "node:path";

const agentDir = path.resolve(process.cwd(), "print-agent");
const res = spawnSync("python", ["-m", "pytest", "tests", "-v"], {
  cwd: agentDir,
  stdio: "inherit",
  env: {
    ...process.env,
    PYTHONPATH: agentDir,
  },
});

process.exit(res.status ?? 1);
