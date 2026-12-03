import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const output = process.env.USAGE_REPORT_PATH ?? "service-usage-report.json";
const input = process.env.USAGE_SOURCE_PATH ?? "data/service-usage.json";

if (!existsSync(output)) {
  execFileSync(process.env.PYTHON ?? "python",
    ["-B", "service_usage.py", input, "--output", output], { stdio: "inherit" });
}
