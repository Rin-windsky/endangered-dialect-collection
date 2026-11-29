import * as THREE from "three";
import { toShapeXY, ringArea } from "./projection";
import { reliefAtShape } from "./relief";
import { terrainHeight } from "./materials";
import { provinceElevation } from "./elevation";
import type { MapDataFeature } from "./types";

const MIN_ISLAND_AREA = 0.12;
const SHOULDER_INSET = 0.16;
const SHOULDER_Y = 0.5;
const ARC_STEPS = 4;
const RELIEF_WORLD = 2.4;
const CAP_SUBDIVIDE = 3;

type Ring2D = {
  pts: [number, number][];
  cap: [number, number][];
  nx: number[];
  ny: number[];
};

/**
 * 单位高度（height=1）圆肩纸山几何，运行时用 mesh.scale.y 编码省份宏观海拔。
 * 顶盖沿省界剖分后统一细分，省内山地/盆地以连续山脊场位移；
 * 起伏使用统一世界尺度，低海拔省份内部也能看清山地。
 */
export function buildProvinceGeometry(feature: MapDataFeature): THREE.BufferGeometry | null {
  const rings = featureRings(feature);
  if (!rings.length) return null;
  const reliefScale = RELIEF_WORLD / terrainHeight(provinceElevation(feature.name));

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const groups: { start: number; count: number; materialIndex: number }[] = [];

  for (const { cap, pts, nx, ny } of rings) {
    const n = pts.length;
    const base = positions.length / 3;
    const levels = ARC_STEPS + 2;
    for (let l = 0; l < levels; l++) {
      const theta = Math.max(0, (l - 1) / ARC_STEPS) * (Math.PI / 2);
      const k = l === 0 ? 0 : 1 - Math.cos(theta);
      const y = l === 0 ? 0 : 1 - SHOULDER_Y + SHOULDER_Y * Math.sin(theta);
      const cos = Math.cos(theta);
      const sin = l === 0 ? 0 : Math.sin(theta);
      for (let i = 0; i < n; i++) {
        const px = pts[i][0] + (cap[i][0] - pts[i][0]) * k;
        const py = pts[i][1] + (cap[i][1] - pts[i][1]) * k;
        positions.push(px, y, -py);
        normals.push(nx[i] * cos, sin, -ny[i] * cos);
        uvs.push(px, py);
      }
    }

    const capBase = positions.length / 3;
    const capPts: THREE.Vector2[] = [];
    const addCapVertex = (x: number, y: number) => {
      const relief = reliefAtShape(x, y) * interiorFade(x, y, cap);
      capPts.push(new THREE.Vector2(x, y));
      positions.push(x, 1 + reliefScale * relief, -y);
      normals.push(0, 0, 0);
      uvs.push(x, y);
      return capPts.length - 1;
    };
    for (const [x, y] of cap) addCapVertex(x, y);

    const capStart = indices.length;
    // 先沿真实省界 earcut，再对所有三角形同层细分；共享边中点，既保凹省界又无 T-junction 裂缝
    const midCache = new Map<string, number>();
    const boundaryCount = capPts.length;
    const edgeKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
    const boundaryEdges = new Set<string>();
    for (let i = 0; i < boundaryCount; i++) boundaryEdges.add(edgeKey(i, (i + 1) % boundaryCount));
    const midpoint = (a: number, b: number, linear: boolean) => {
      const key = edgeKey(a, b);
      const cached = midCache.get(key);
      if (cached !== undefined) return cached;
      const pa = capPts[a];
      const pb = capPts[b];
      const id = addCapVertex((pa.x + pb.x) / 2, (pa.y + pb.y) / 2);
      if (linear) {
        const ai = (capBase + a) * 3 + 1;
        const bi = (capBase + b) * 3 + 1;
        positions[(capBase + id) * 3 + 1] = (positions[ai] + positions[bi]) / 2;
      }
      midCache.set(key, id);
      return id;
    };
    const split = (
      a: number,
      b: number,
      c: number,
      depth: number,
      abBoundary: boolean,
      bcBoundary: boolean,
      caBoundary: boolean,
    ): void => {
      if (depth === 0) {
        const pa = capPts[a];
        const pb = capPts[b];
        const pc = capPts[c];
        const cross = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x);
        if (cross >= 0) indices.push(capBase + a, capBase + b, capBase + c);
        else indices.push(capBase + a, capBase + c, capBase + b);
        return;
      }
      const ab = midpoint(a, b, abBoundary);
      const bc = midpoint(b, c, bcBoundary);
      const ca = midpoint(c, a, caBoundary);
      split(a, ab, ca, depth - 1, abBoundary, false, caBoundary);
      split(ab, b, bc, depth - 1, abBoundary, bcBoundary, false);
      split(ca, bc, c, depth - 1, false, bcBoundary, caBoundary);
      split(ab, bc, ca, depth - 1, false, false, false);
    };
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(capPts.slice(), [])) {
      split(
        a,
        b,
        c,
        CAP_SUBDIVIDE,
        boundaryEdges.has(edgeKey(a, b)),
        boundaryEdges.has(edgeKey(b, c)),
        boundaryEdges.has(edgeKey(c, a)),
      );
    }
    groups.push({ start: capStart, count: indices.length - capStart, materialIndex: 0 });
    smoothCapNormals(positions, normals, indices, capStart, capBase, capPts.length);

    const sideStart = indices.length;
    for (let l = 0; l < levels - 1; l++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const a = base + l * n + i;
        const b = base + l * n + j;
        const c = base + (l + 1) * n + i;
        const d = base + (l + 1) * n + j;
        indices.push(a, d, c, a, b, d);
      }
    }
    groups.push({ start: sideStart, count: indices.length - sideStart, materialIndex: 1 });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  for (const g of groups) geometry.addGroup(g.start, g.count, g.materialIndex);
  return geometry;
}

/** 青灰省界贴合平整的顶盖边缘 */
export function buildOutline(feature: MapDataFeature, material: THREE.LineBasicMaterial): THREE.Group {
  const outline = new THREE.Group();
  for (const { cap } of featureRings(feature)) {
    const coords: number[] = [];
    for (const [px, py] of cap) coords.push(px, 1.012, -py);
    coords.push(coords[0], coords[1], coords[2]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
    outline.add(new THREE.Line(geometry, material));
  }
  return outline;
}

function interiorFade(x: number, y: number, ring: [number, number][]) {
  let minD2 = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2));
    const px = x - (a[0] + dx * t);
    const py = y - (a[1] + dy * t);
    minD2 = Math.min(minD2, px * px + py * py);
  }
  const k = Math.min(1, Math.sqrt(minD2) / 0.85);
  return k * k * (3 - 2 * k);
}

function smoothCapNormals(
  positions: number[],
  normals: number[],
  indices: number[],
  capStart: number,
  capBase: number,
  capCount: number,
) {
  const acc = new Float32Array(capCount * 3);
  for (let i = capStart; i < indices.length; i += 3) {
    const a = indices[i] - capBase;
    const b = indices[i + 1] - capBase;
    const c = indices[i + 2] - capBase;
    if (a < 0 || b < 0 || c < 0 || a >= capCount || b >= capCount || c >= capCount) break;
    const ai = (capBase + a) * 3;
    const bi = (capBase + b) * 3;
    const ci = (capBase + c) * 3;
    const ux = positions[bi] - positions[ai];
    const uy = positions[bi + 1] - positions[ai + 1];
    const uz = positions[bi + 2] - positions[ai + 2];
    const vx = positions[ci] - positions[ai];
    const vy = positions[ci + 1] - positions[ai + 1];
    const vz = positions[ci + 2] - positions[ai + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      acc[v * 3] += nx;
      acc[v * 3 + 1] += ny;
      acc[v * 3 + 2] += nz;
    }
  }
  for (let v = 0; v < capCount; v++) {
    const x = acc[v * 3];
    const y = acc[v * 3 + 1];
    const z = acc[v * 3 + 2];
    const len = Math.hypot(x, y, z) || 1;
    normals[(capBase + v) * 3] = x / len;
    normals[(capBase + v) * 3 + 1] = y / len;
    normals[(capBase + v) * 3 + 2] = z / len;
  }
}

function featureRings(feature: MapDataFeature): Ring2D[] {
  return feature.rings
    .map((r) => r.pts)
    .filter((r) => r.length >= 4)
    .filter((r, i) => i === 0 || ringArea(r) >= MIN_ISLAND_AREA)
    .map(prepareRing)
    .filter((r): r is Ring2D => r !== null);
}

function prepareRing(ring: number[][]): Ring2D | null {
  const pts: [number, number][] = ring.map(([lon, lat]) => toShapeXY(lon, lat));
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  const n = pts.length;
  if (n < 3) return null;
  if (signedArea(pts) < 0) pts.reverse();

  let cx = 0;
  let cy = 0;
  for (const [x, y] of pts) {
    cx += x;
    cy += y;
  }
  cx /= n;
  cy /= n;
  let rMean = 0;
  for (const [x, y] of pts) rMean += Math.hypot(x - cx, y - cy);
  rMean /= n;
  const s = Math.max(0.82, 1 - SHOULDER_INSET / Math.max(0.2, rMean));
  const cap: [number, number][] = pts.map(([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s]);

  const nx: number[] = [];
  const ny: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const ein = norm(cur[0] - prev[0], cur[1] - prev[1]);
    const eout = norm(next[0] - cur[0], next[1] - cur[1]);
    const vx = ein[1] + eout[1];
    const vy = -ein[0] - eout[0];
    const len = Math.hypot(vx, vy) || 1;
    nx.push(vx / len);
    ny.push(vy / len);
  }
  // 法线沿省界宽域平滑：碎段海岸的逐段朝向差会呈「百褶帘」竖纹，只糊 shading 不动省界
  for (let k = 0; k < 14; k++) {
    const sx = [...nx];
    const sy = [...ny];
    for (let i = 0; i < n; i++) {
      const p = (i + n - 1) % n;
      const q = (i + 1) % n;
      const vx = sx[p] + 2 * sx[i] + sx[q];
      const vy = sy[p] + 2 * sy[i] + sy[q];
      const len = Math.hypot(vx, vy) || 1;
      nx[i] = vx / len;
      ny[i] = vy / len;
    }
  }
  return { pts, cap, nx, ny };
}

function norm(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

function signedArea(pts: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return s / 2;
}
