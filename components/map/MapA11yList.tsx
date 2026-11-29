"use client";

import type { MapRegionStat } from "@/lib/types";

export function MapA11yList({
  regions,
  selectedId,
  onSelect,
}: {
  regions: MapRegionStat[];
  selectedId: string | null;
  onSelect: (regionId: string) => void;
}) {
  return (
    <nav className="map-a11y" aria-label="省份键盘导航">
      <ul>
        {regions.map((region) => (
          <li key={region.regionId}>
            <button
              type="button"
              aria-expanded={selectedId === region.regionId}
              onClick={() => onSelect(region.regionId)}
            >
              {region.name}，{region.count} 件收藏
              {region.languages.length > 0 ? `，${region.languages.length} 种方言` : ""}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}