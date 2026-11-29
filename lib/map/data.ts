import type { MapData } from "./types";

let cache: MapData | null = null;

export async function loadMapData(signal?: AbortSignal): Promise<MapData> {
  if (cache) return cache;
  const res = await fetch("/maps/china-map-data.json", { signal, cache: "force-cache" });
  if (!res.ok) throw new Error("地图数据加载失败");
  cache = (await res.json()) as MapData;
  return cache;
}