"use client";

import { SiteLink as Link } from "@/components/ui/SiteLink";
import type { MapRegionStat } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";

export function MobileRegionList({ regions }: { regions: MapRegionStat[] }) {
  const sorted = [...regions].sort((a, b) => b.count - a.count);
  const maxCount = Math.max(1, ...sorted.map((region) => region.count));

  if (sorted.length === 0) {
    return (
      <div className="map-empty">
        <p className="state-title">地图上还没有被点亮的地方</p>
        <p className="state-desc">第一段公开的录音，会在这里留下第一个颜色。</p>
        <Link href="/submit" className="btn btn-primary btn-sm">
          成为第一个讲述者
        </Link>
      </div>
    );
  }

  return (
    <div className="map-mobile-list">
      <div className="map-list-head">
        <h2>被点亮的地区</h2>
        <span>按收藏数排序</span>
      </div>
      <ol className="region-list">
        {sorted.map((region, index) => (
          <li key={region.regionId}>
            <Link
              href={`/collections?regionId=${encodeURIComponent(region.regionId)}`}
              className="region-row"
            >
              <span className="region-index tnum">{String(index + 1).padStart(2, "0")}</span>
              <span className="region-main">
                <span className="region-name">{region.name}</span>
                <span className="region-bar">
                  <i style={{ width: `${Math.max(8, (region.count / maxCount) * 100)}%` }} />
                </span>
                {region.languages.length > 0 ? (
                  <span className="region-langs">
                    {region.languages.slice(0, 3).map((language) => language.name).join(" · ")}
                    {region.languages.length > 3 ? " …" : ""}
                  </span>
                ) : null}
              </span>
              <span className="region-count tnum">{region.count} 件</span>
              <Icon name="arrow-right" size={13} />
            </Link>
          </li>
        ))}
      </ol>
      <p className="map-list-note">
        仅展示已公开收藏的地区。没有出现的省份，安静地等待第一段乡音。
      </p>
    </div>
  );
}