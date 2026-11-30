"use client";

import { SiteLink as Link } from "@/components/ui/SiteLink";
import type { MapRegionStat } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";

export function MapPanel({
  region,
  onClose,
}: {
  region: MapRegionStat | null;
  onClose: () => void;
}) {
  return (
    <aside
      className={`map-scroll-panel${region ? " is-open" : ""}`}
      aria-label="省份方言卷轴"
      aria-hidden={!region}
    >
      {region ? (
        <div className="map-scroll-inner" key={region.regionId}>
          <header className="map-scroll-head">
            <div>
              <p className="eyebrow">省域</p>
              <h2 className="map-scroll-title">{region.name}</h2>
            </div>
            <button type="button" className="map-scroll-close" onClick={onClose} aria-label="收起卷轴，返回全国">
              <Icon name="close" size={15} />
            </button>
          </header>

          <p className="map-scroll-count">
            <strong className="tnum">{region.count}</strong> 件公开收藏
            {region.languages.length > 0 ? <> · <strong className="tnum">{region.languages.length}</strong> 种方言</> : null}
          </p>

          {region.languages.length > 0 ? (
            <div className="map-scroll-section">
              <h3>方言谱</h3>
              <ul className="map-lang-list">
                {region.languages.map((language) => (
                  <li key={language.languageId ?? "unknown"}>
                    <span className="map-lang-name">{language.name}</span>
                    <span className="map-lang-count tnum">{language.count} 件</span>
                    <Link
                      className="map-lang-listen"
                      href={`/collections?regionId=${encodeURIComponent(region.regionId)}${
                        language.languageId ? `&languageId=${encodeURIComponent(language.languageId)}` : ""
                      }`}
                    >
                      <Icon name="play" size={11} />
                      听一听
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="map-scroll-note">方言谱整理中，先去看看这片土地上的声音。</p>
          )}

          <Link
            href={`/collections?regionId=${encodeURIComponent(region.regionId)}`}
            className="btn btn-primary map-scroll-cta"
          >
            进入收藏馆
            <Icon name="arrow-right" size={14} />
          </Link>

          <p className="map-scroll-disclaimer">
            示意性沙盘，不作为国界依据；方言分布交错，省界不代表语言边界。
          </p>
        </div>
      ) : null}
    </aside>
  );
}