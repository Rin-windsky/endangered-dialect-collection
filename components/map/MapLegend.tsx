"use client";

import { useEffect, useState } from "react";
import { loadMapData } from "@/lib/map/data";

function InsetMap() {
  const [paths, setPaths] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    loadMapData()
      .then((data) => {
        if (!active || !data.inset.length) return;
        let minLon = Infinity;
        let maxLon = -Infinity;
        let minLat = Infinity;
        let maxLat = -Infinity;
        for (const ring of data.inset) {
          for (const [lon, lat] of ring) {
            if (lon < minLon) minLon = lon;
            if (lon > maxLon) maxLon = lon;
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
          }
        }
        const w = 84;
        const h = 108;
        const pad = 6;
        const scale = Math.min((w - pad * 2) / (maxLon - minLon), (h - pad * 2) / (maxLat - minLat));
        const ox = (w - (maxLon - minLon) * scale) / 2;
        const oy = (h - (maxLat - minLat) * scale) / 2;
        const next = data.inset.map((ring) => {
          const d = ring
            .map(([lon, lat], i) => {
              const x = ox + (lon - minLon) * scale;
              const y = h - oy - (lat - minLat) * scale;
              return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join("");
          return `${d}Z`;
        });
        setPaths(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <figure className="map-inset" aria-label="南海诸岛附图">
      <svg viewBox="0 0 84 108" role="img" aria-label="南海诸岛示意">
        <rect x="0.5" y="0.5" width="83" height="107" className="map-inset-frame" />
        {paths.map((d, i) => (
          <path key={i} d={d} className="map-inset-island" />
        ))}
      </svg>
      <figcaption>南海诸岛</figcaption>
    </figure>
  );
}

export function MapLegend() {
  return (
    <div className="map-legend-col" aria-hidden="true">
      <div className="map-compass">
        <i className="map-compass-needle" />
        <span>北</span>
      </div>
      <div className="map-legend-vertical">
        <span className="map-legend-title">收藏之多寡</span>
        <span className="map-legend-end">多</span>
        <i className="map-legend-ink" />
        <span className="map-legend-end">少</span>
      </div>
      <InsetMap />
    </div>
  );
}

export function MapFootnote() {
  return (
    <p className="map-footnote">
      高度与墨色 = 收藏之多寡 · 底图来源：DataV.GeoAtlas（仅供演示，公网发布须换标准地图并标注审图号）
    </p>
  );
}