import { isDay, type UsageFilters } from "./analytics";

export function parseFilters(params: URLSearchParams): UsageFilters | string {
  for (const key of params.keys()) {
    if (key !== "service" && key !== "startDate" && key !== "endDate") {
      return "Unsupported filter: " + key;
    }
    if (params.getAll(key).length > 1) return "Repeated filter: " + key;
  }
  const service = params.get("service")?.trim().toLowerCase();
  const startDate = params.get("startDate") ?? undefined;
  const endDate = params.get("endDate") ?? undefined;
  if (service === "") return "service must not be blank";
  if (startDate !== undefined && !isDay(startDate)) return "startDate must be YYYY-MM-DD";
  if (endDate !== undefined && !isDay(endDate)) return "endDate must be YYYY-MM-DD";
  if (startDate && endDate && startDate > endDate) return "startDate must be on or before endDate";
  return { service, startDate, endDate };
}

