import type * as THREE from "three";
import type { LabelEntry } from "./types";

const v = { x: 0, y: 0, z: 0 };

/** 3D 点 → 屏幕坐标（纯函数，vec 为复用临时向量） */
export function projectPoint(
  point: THREE.Vector3,
  camera: THREE.Camera,
  rect: { width: number; height: number },
  tmp: THREE.Vector3,
): { x: number; y: number; behind: boolean } {
  tmp.copy(point).project(camera);
  v.x = (tmp.x * 0.5 + 0.5) * rect.width;
  v.y = (-tmp.y * 0.5 + 0.5) * rect.height;
  v.z = tmp.z;
  return { x: v.x, y: v.y, behind: tmp.z > 1 };
}

/** LOD 档位：0 九州（简称+数字）/ 1 州域（+全称）/ 2 方言语（焦点省详情在面板） */
export function lodLevel(dn: number): 0 | 1 | 2 {
  if (dn > 0.82) return 0;
  if (dn > 0.45) return 1;
  return 2;
}

/**
 * 贪心避让：优先级高者先放（选中 > 收藏数 > 面积），
 * 与已放置矩形相撞或距边 < margin 即隐藏。返回应隐藏的 id 集合。
 */
export function hiddenLabels(entries: LabelEntry[], rect: { width: number; height: number }, margin = 24): Set<string> {
  const hidden = new Set<string>();
  const placed: LabelEntry[] = [];
  const sorted = [...entries].sort((a, b) => b.priority - a.priority);
  for (const e of sorted) {
    if (e.behind) {
      hidden.add(e.id);
      continue;
    }
    const halfW = e.width / 2;
    const halfH = e.height / 2;
    if (
      e.x - halfW < margin ||
      e.x + halfW > rect.width - margin ||
      e.y - halfH < margin ||
      e.y + halfH > rect.height - margin
    ) {
      hidden.add(e.id);
      continue;
    }
    const collides = placed.some(
      (p) =>
        Math.abs(e.x - p.x) < halfW + p.width / 2 &&
        Math.abs(e.y - p.y) < halfH + p.height / 2,
    );
    if (collides) {
      hidden.add(e.id);
      continue;
    }
    placed.push(e);
  }
  return hidden;
}