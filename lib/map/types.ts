import type { MapRegionStat } from "@/lib/types";

export type MapDataRing = { pts: number[][]; area: number };

export type MapDataFeature = {
  name: string;
  short: string;
  center: [number, number];
  rings: MapDataRing[];
};

export type MapData = {
  features: MapDataFeature[];
  inset: number[][][];
};

export type SceneOptions = {
  reducedMotion: boolean;
  shadows: boolean;
  maxDpr: number;
  labelLayer: HTMLElement;
  onSelect: (regionId: string) => void;
  onDeselect: () => void;
  onHover: (regionId: string | null) => void;
  onReady?: (info: { buildMs: number; firstFrameMs: number }) => void;
  onContextLost?: () => void;
};

export type MapScene = {
  setStats(stats: MapRegionStat[]): void;
  flyToRegion(regionId: string, opts?: { ms?: number; panelWidth?: number }): void;
  reset(): void;
  resize(): void;
  dolly(factor: number): void;
  destroy(): void;
};

export type LabelEntry = {
  id: string;
  x: number;
  y: number;
  behind: boolean;
  width: number;
  height: number;
  priority: number;
};