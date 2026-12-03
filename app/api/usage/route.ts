import { analyzeUsage } from "../../../lib/analytics";
import { loadUsageReport, qualityWarnings } from "../../../lib/usage-data";
import { parseFilters } from "../../../lib/usage-filters";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const filters = parseFilters(new URL(request.url).searchParams);
  if (typeof filters === "string") {
    return Response.json({ error: filters }, { status: 400 });
  }
  try {
    const report = await loadUsageReport();
    return Response.json({
      ...analyzeUsage(report.records, filters),
      dataQualityWarnings: qualityWarnings(report),
    });
  } catch (error) {
    console.error("Unable to serve the usage report", error);
    return Response.json({ error: "Usage data is unavailable" }, { status: 503 });
  }
}

