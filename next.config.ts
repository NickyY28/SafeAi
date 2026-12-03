import type { NextConfig } from "next";

const config: NextConfig = {
  outputFileTracingIncludes: {
    "/api/usage": ["./service-usage-report.json"],
  },
};

export default config;
