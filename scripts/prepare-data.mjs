import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const output = process.env.USAGE_REPORT_PATH ?? "service-usage-report.json";
const localInput = process.env.USAGE_SOURCE_PATH ?? join(homedir(), "Downloads", "service-usage.json");

if (!existsSync(output)) {
  let temporaryDirectory;
  try {
    let input = localInput;
    if (!existsSync(input) && !process.env.USAGE_SOURCE_PATH) {
      const response = await fetch("https://hiring.safeai.global/datasets/service-usage.json", {
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error("Dataset download returned HTTP " + response.status);
      temporaryDirectory = await mkdtemp(join(tmpdir(), "service-usage-"));
      input = join(temporaryDirectory, "service-usage.json");
      await writeFile(input, Buffer.from(await response.arrayBuffer()), { flag: "wx" });
    }
    execFileSync(process.env.PYTHON ?? "python",
      ["-B", "service_usage.py", input, "--output", output], { stdio: "inherit" });
  } finally {
    if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
  }
}
