"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fetchMapOverview } from "@/lib/api/map";
import { errorMessage } from "@/lib/api/errors";
import { htmlHref } from "@/lib/route-params";
import type { MapOverview } from "@/lib/types";
import { SiteLink as Link } from "@/components/ui/SiteLink";
import { Pseudo3DMap } from "@/components/map/Pseudo3DMap";
import { MapPanel } from "@/components/map/MapPanel";
import { MapA11yList } from "@/components/map/MapA11yList";
import { MobileRegionList } from "@/components/map/MobileRegionList";
import { InkWash } from "@/components/map/InkWash";
import { ErrorState, LoadingBlock } from "@/components/ui/State";

const PANEL_WIDTH = 344;

type Capabilities = {
  mobile: boolean;
  wide: boolean;
  reducedMotion: boolean;
  webgl: boolean;
  shadows: boolean;
  maxDpr: number;
};

function detectCapabilities(): Capabilities {
  if (typeof window === "undefined") {
    return { mobile: false, wide: true, reducedMotion: false, webgl: true, shadows: true, maxDpr: 2 };
  }
  let webgl = false;
  try {
    const probe = document.createElement("canvas");
    const ctx = probe.getContext("webgl2") ?? probe.getContext("webgl");
    webgl = Boolean(ctx);
    ctx?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl = false;
  }
  const navigatorExt = navigator as Navigator & { deviceMemory?: number };
  const lowEnd =
    (navigator.hardwareConcurrency ?? 8) <= 2 || (navigatorExt.deviceMemory ?? 8) <= 2;
  return {
    mobile: window.matchMedia("(max-width: 767px)").matches,
    wide: window.matchMedia("(min-width: 981px)").matches,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    webgl,
    shadows: !lowEnd,
    maxDpr: lowEnd ? 1 : 2,
  };
}

export function MapView() {
  const searchParams = useSearchParams();

  const [overview, setOverview] = useState<MapOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [caps, setCaps] = useState<Capabilities>(detectCapabilities);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [inkTrigger, setInkTrigger] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchMapOverview()
      .then((payload) => {
        if (active) setOverview(payload);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "地图数据加载失败"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 767px)");
    const wideQuery = window.matchMedia("(min-width: 981px)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () =>
      setCaps((prev) => ({
        ...prev,
        mobile: mobileQuery.matches,
        wide: wideQuery.matches,
        reducedMotion: motionQuery.matches,
      }));
    mobileQuery.addEventListener("change", update);
    wideQuery.addEventListener("change", update);
    motionQuery.addEventListener("change", update);
    return () => {
      mobileQuery.removeEventListener("change", update);
      wideQuery.removeEventListener("change", update);
      motionQuery.removeEventListener("change", update);
    };
  }, []);

  const regions = useMemo(() => overview?.regions ?? [], [overview]);
  const regionParam = searchParams.get("region");
  const useList = caps.mobile || !caps.webgl;

  useEffect(() => {
    if (!regionParam || regions.length === 0) return;
    const match = regions.find(
      (region) =>
        region.regionId === regionParam ||
        region.mapKey === regionParam ||
        region.name === regionParam
    );
    if (match) setSelectedId(match.regionId);
  }, [regionParam, regions]);

  // 进入沙盘时播放一次水墨转场
  const sandboxVisible = !loading && !error && !useList;
  useEffect(() => {
    if (sandboxVisible) setInkTrigger((value) => value + 1);
  }, [sandboxVisible]);

  const selected = regions.find((region) => region.regionId === selectedId) ?? null;
  const panelWidth = caps.wide ? PANEL_WIDTH : 0;

  const handleSelect = useCallback(
    (regionId: string) => {
      const region = regions.find((entry) => entry.regionId === regionId);
      setSelectedId(regionId);
      setInkTrigger((value) => value + 1);
      setAnnounce(region ? `已进入${region.name}，${region.count} 件收藏` : "");
      window.history.replaceState(null, "", htmlHref(`/map?region=${encodeURIComponent(regionId)}`));
    },
    [regions]
  );

  const handleDeselect = useCallback(() => {
    setSelectedId((prev) => {
      if (prev) setAnnounce("已返回全国视图");
      return null;
    });
    window.history.replaceState(null, "", htmlHref("/map"));
  }, []);

  const stats = overview?.totals ?? null;

  const sandbox = (
    <div className="map-stage-frame map-fullscreen">
      <div className="map-stage pseudo3d-stage">
        <Pseudo3DMap
          stats={regions}
          selectedId={selectedId}
          panelWidth={selected ? panelWidth : 0}
          reducedMotion={caps.reducedMotion}
          shadows={caps.shadows}
          maxDpr={caps.maxDpr}
          onSelect={handleSelect}
          onDeselect={handleDeselect}
          onHover={() => {}}
        />
        {regions.length === 0 ? (
          <div className="map-empty-overlay">
            <p className="state-title">地图上还没有被点亮的地方</p>
            <p className="state-desc">第一段公开的录音，会在这里留下第一座墨色的小山。</p>
            <Link href="/submit" className="btn btn-primary btn-sm">
              成为第一个讲述者
            </Link>
          </div>
        ) : null}
      </div>

      <MapPanel region={selected} onClose={handleDeselect} />
      <MapA11yList regions={regions} selectedId={selectedId} onSelect={handleSelect} />
      <InkWash trigger={inkTrigger} reducedMotion={caps.reducedMotion} />
    </div>
  );

  const listHeader = (
    <header className="page-head map-head">
      <div className="page-head-main">
        <p className="eyebrow">方言地图</p>
        <h1 className="page-title">乡音地图</h1>
        <p className="page-lead">
          声音是有地理形状的。纸盘越高、墨色越浓的地方，被收藏的乡音越多。
        </p>
      </div>
      {stats ? (
        <div className="map-stats">
          <div>
            <strong className="tnum">{stats.regions}</strong>
            <span>个省级地区有收藏</span>
          </div>
          <div>
            <strong className="tnum">{stats.items}</strong>
            <span>件公开声音</span>
          </div>
          <div>
            <strong className="tnum">{stats.languages}</strong>
            <span>种方言被记录</span>
          </div>
        </div>
      ) : null}
    </header>
  );

  return (
    <div className="map-view">
      {loading ? (
        <div className="container">
          <div className="map-panel-loading">
            <LoadingBlock label="正在读取地图与收藏数据" />
          </div>
        </div>
      ) : error ? (
        <div className="container">
          <ErrorState description={error} onRetry={() => setAttempt((value) => value + 1)} />
        </div>
      ) : useList ? (
        <div className="container">
          {listHeader}
          <MobileRegionList regions={regions} />
        </div>
      ) : (
        sandbox
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}