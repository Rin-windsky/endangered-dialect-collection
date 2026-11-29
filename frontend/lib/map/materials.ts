import * as THREE from "three";

/** 地势高度：真实海拔归一化值 → 世界单位，西高东低 */
export function terrainHeight(elevation: number): number {
  return 0.3 + 2.4 * elevation;
}

const LOWLAND = new THREE.Color("#D9C4AE");
const HIGHLAND = new THREE.Color("#C7A98F");
const DIALECT = new THREE.Color("#C07A5A");

/** 省界描边与选中重点共用的陶土红 */
export const BORDER_COLOR = new THREE.Color("#A85430");
export const BORDER_OPACITY = 0.25;
export const SELECTED_BORDER_OPACITY = 0.95;

/** 暖陶土基底向暗部地层过渡 */
export function terrainColor(elevation: number): THREE.Color {
  return LOWLAND.clone().lerp(HIGHLAND, elevation);
}

/** 方言省份与当前选中省份使用的陶土高亮面 */
export function dialectColor(): THREE.Color {
  return DIALECT.clone();
}

/** 省份轮廓线材质，透明度由选中态驱动 */
export function makeProvinceOutlineMaterial(): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: BORDER_COLOR,
    transparent: true,
    opacity: BORDER_OPACITY,
    depthWrite: false,
  });
}

/** 程序化宣纸地面纹理，零图片资源 */
export function makePaperTexture(
  size: number,
  base: string,
  grain: number,
  washes: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);

  for (let i = 0; washes && i < 5; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = size * (0.2 + Math.random() * 0.3);
    const tone = i % 2 ? "rgba(196,168,124," : "rgba(183,148,120,";
    const alpha = 0.04 + Math.random() * 0.04;
    // 环面回绕绘制，避免 RepeatWrapping 在 tile 边缘留下接缝
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const rg = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        rg.addColorStop(0, `${tone}${alpha})`);
        rg.addColorStop(1, `${tone}0)`);
        g.fillStyle = rg;
        g.fillRect(0, 0, size, size);
      }
    }
  }

  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 255 * grain;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n * 0.9;
  }
  g.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

/** 省份材质：顶面侧壁同一纯色，靠光照与圆肩塑造体积 */
export function makeProvinceMaterials(color: THREE.Color): [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  const face = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.94,
    metalness: 0,
  });
  const side = new THREE.MeshStandardMaterial({
    color: color.clone(),
    roughness: 1,
    metalness: 0,
  });
  return [face, side];
}
