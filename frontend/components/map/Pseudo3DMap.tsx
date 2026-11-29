"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { MapRegionStat } from "@/lib/types";
import type { MapScene } from "@/lib/map/types";
import { LoadingBlock } from "@/components/ui/State";

export type Pseudo3DMapHandle = {
  dolly(factor: number): void;
  reset(): void;
};

type Props = {
  stats: MapRegionStat[];
  selectedId: string | null;
  panelWidth: number;
  reducedMotion: boolean;
  shadows: boolean;
  maxDpr: number;
  onSelect: (regionId: string) => void;
  onDeselect: () => void;
  onHover: (regionId: string | null) => void;
  onReady?: (info: { buildMs: number; firstFrameMs: number }) => void;
};

export const Pseudo3DMap = forwardRef<Pseudo3DMapHandle, Props>(function Pseudo3DMap(props, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MapScene | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "lost">("loading");
  const [attempt, setAttempt] = useState(0);
  const [readyTick, setReadyTick] = useState(0);

  useImperativeHandle(ref, () => ({
    dolly: (factor) => engineRef.current?.dolly(factor),
    reset: () => engineRef.current?.reset(),
  }));

  useEffect(() => {
    let disposed = false;
    let engine: MapScene | null = null;
    let observer: ResizeObserver | null = null;
    setStatus("loading");

    (async () => {
      try {
        const { createMapScene } = await import("@/lib/map/scene");
        if (disposed || !canvasRef.current || !labelRef.current) return;
        engine = await createMapScene(canvasRef.current, {
          reducedMotion: propsRef.current.reducedMotion,
          shadows: propsRef.current.shadows,
          maxDpr: propsRef.current.maxDpr,
          labelLayer: labelRef.current,
          onSelect: (regionId) => propsRef.current.onSelect(regionId),
          onDeselect: () => propsRef.current.onDeselect(),
          onHover: (regionId) => propsRef.current.onHover(regionId),
          onReady: (info) => {
            if (disposed) return;
            setStatus("ready");
            setReadyTick((value) => value + 1);
            propsRef.current.onReady?.(info);
          },
          onContextLost: () => {
            if (!disposed) setStatus("lost");
          },
        });
        if (disposed) {
          engine.destroy();
          return;
        }
        engineRef.current = engine;
        engine.setStats(propsRef.current.stats);
        observer = new ResizeObserver(() => engine?.resize());
        observer.observe(canvasRef.current);
      } catch {
        if (!disposed) setStatus("error");
      }
    })();

    return () => {
      disposed = true;
      observer?.disconnect();
      engine?.destroy();
      engineRef.current = null;
    };
  }, [attempt, props.reducedMotion, props.shadows, props.maxDpr]);

  useEffect(() => {
    if (status === "ready") engineRef.current?.setStats(props.stats);
  }, [props.stats, status]);

  const prevSelected = useRef<string | null>(null);
  useEffect(() => {
    if (status !== "ready") return;
    const engine = engineRef.current;
    if (!engine) return;
    if (props.selectedId) {
      engine.flyToRegion(props.selectedId, { panelWidth: props.panelWidth });
    } else if (prevSelected.current) {
      engine.reset();
    }
    prevSelected.current = props.selectedId;
  }, [props.selectedId, props.panelWidth, status, readyTick]);

  return (
    <div className="map-canvas-wrap pseudo3d-wrap">
      <canvas
        ref={canvasRef}
        className="map-canvas pseudo3d-canvas"
        tabIndex={0}
        role="img"
        aria-label="中国省级方言收藏分布示意图"
      />
      <div ref={labelRef} className="map-label-layer" data-lod="0" aria-hidden="true" />
      {status === "loading" ? (
        <div className="map-loading">
          <LoadingBlock label="正在展开地图" lines={2} />
        </div>
      ) : null}
      {status === "error" ? (
        <div className="map-loading">
          <div className="state-box">
            <p className="state-title">沙盘加载失败</p>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setAttempt((value) => value + 1)}
            >
              重新加载
            </button>
          </div>
        </div>
      ) : null}
      {status === "lost" ? (
        <div className="map-loading">
          <div className="state-box">
            <p className="state-title">图形上下文丢失，请刷新重试</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => window.location.reload()}>
              刷新页面
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
});