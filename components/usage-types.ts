import type { analyzeUsage } from "../lib/analytics";
import type { qualityWarnings } from "../lib/usage-data";

export type UsageResponse = ReturnType<typeof analyzeUsage> & {
  dataQualityWarnings: ReturnType<typeof qualityWarnings>;
};

