export const LON0 = 104;
export const LAT0 = 34;
export const KX = Math.cos((LAT0 * Math.PI) / 180);

/** 经纬 → Shape 平面坐标（y 北向）；挤出 rotateX(-90°) 后北 = -z */
export function toShapeXY(lon: number, lat: number): [number, number] {
  return [(lon - LON0) * KX, lat - LAT0];
}

/** 经纬 → 世界坐标（x, z），北 = -z */
export function toWorldXZ(lon: number, lat: number): [number, number] {
  const [x, y] = toShapeXY(lon, lat);
  return [x, -y];
}

export function ringArea(ring: number[][]): number {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const q = ring[(i + ring.length - 1) % ring.length];
    const p = ring[i];
    s += q[0] * p[1] - p[0] * q[1];
  }
  return Math.abs(s / 2);
}

export function ringBounds(rings: number[][][]): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      const [x, z] = toWorldXZ(lon, lat);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }
  return { minX, maxX, minZ, maxZ };
}