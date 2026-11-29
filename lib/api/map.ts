import type { MapOverview, MapRegion } from "@/lib/types";
import { api } from "./client";
import { isApiError } from "./errors";

/** 首屏一次拿全；后端未提供 overview 时降级到 /map/regions（方言谱为空） */
export async function fetchMapOverview(): Promise<MapOverview> {
  try {
    return await api.get<MapOverview>("/map/overview");
  } catch (err) {
    if (isApiError(err) && err.status === 404) {
      const regions = await api.get<MapRegion[]>("/map/regions");
      return {
        regions: regions.map((region) => ({ ...region, languages: [] })),
        totals: {
          regions: regions.length,
          items: regions.reduce((sum, region) => sum + region.count, 0),
          languages: 0,
        },
      };
    }
    throw err;
  }
}