"use client";

import { Icon } from "@/components/ui/Icon";

export function MapControls({
  onZoomIn,
  onZoomOut,
  onReset,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
}) {
  return (
    <div className="map-controls" role="group" aria-label="地图视图控制">
      <button type="button" onClick={onZoomIn} aria-label="放大" title="放大（+）">
        <Icon name="plus" size={14} />
      </button>
      <button type="button" onClick={onZoomOut} aria-label="缩小" title="缩小（−）">
        <span aria-hidden="true" className="map-minus">−</span>
      </button>
      <button type="button" onClick={onReset} aria-label="复位全国视图" title="复位（Esc）">
        <Icon name="refresh" size={14} />
      </button>
    </div>
  );
}