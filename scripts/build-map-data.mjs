import fs from 'node:fs';

const raw = JSON.parse(fs.readFileSync('scripts/data/china-provinces.json', 'utf8'));

const SHORT = {
  北京市: '京',
  天津市: '津',
  河北省: '冀',
  山西省: '晋',
  内蒙古自治区: '蒙',
  辽宁省: '辽',
  吉林省: '吉',
  黑龙江省: '黑',
  上海市: '沪',
  江苏省: '苏',
  浙江省: '浙',
  安徽省: '皖',
  福建省: '闽',
  江西省: '赣',
  山东省: '鲁',
  河南省: '豫',
  湖北省: '鄂',
  湖南省: '湘',
  广东省: '粤',
  广西壮族自治区: '桂',
  海南省: '琼',
  重庆市: '渝',
  四川省: '川',
  贵州省: '黔',
  云南省: '滇',
  西藏自治区: '藏',
  陕西省: '陕',
  甘肃省: '甘',
  青海省: '青',
  宁夏回族自治区: '宁',
  新疆维吾尔自治区: '新',
  台湾省: '台',
  香港特别行政区: '港',
  澳门特别行政区: '澳',
};

/** Douglas–Peucker，经纬度空间，tol=0.008° ≈ 1 km。
 *  闭合环首尾同点会使基线长度为零，先按距首点最远处拆成两段再简化。 */
function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [];
  const closed = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
  if (closed) {
    let far = 1;
    let maxDist = -1;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
      if (d > maxDist) {
        maxDist = d;
        far = i;
      }
    }
    keep[far] = 1;
    stack.push([0, far], [far, pts.length - 1]);
  } else {
    stack.push([0, pts.length - 1]);
  }
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1e-9;
    let maxD = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

const area = (r) =>
  Math.abs(
    r.reduce((s, p, i) => {
      const q = r[(i + r.length - 1) % r.length];
      return s + q[0] * p[1] - p[0] * q[1];
    }, 0) / 2,
  );

const round = (v) => Math.round(v * 1000) / 1000;

const features = [];
const inset = [];
let vertexCount = 0;

for (const f of raw.features) {
  const name = f.properties?.name;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  if (!name) {
    inset.push(...polys.map((p) => p[0]));
    continue;
  }
  const rings = [];
  for (const poly of polys) {
    const ring = poly[0];
    const lat = ring.reduce((s, c) => s + c[1], 0) / ring.length;
    if (lat < 17.4) {
      inset.push(ring);
      continue;
    }
    const pts = simplify(ring, 0.03).map(([lo, la]) => [round(lo), round(la)]);
    if (pts.length < 4) continue;
    rings.push({ pts, area: area(pts) });
  }
  if (!rings.length) continue;
  rings.sort((a, b) => b.area - a.area);
  // 小岛礁不入库（最大环永远保留），与几何阶段 minIslandArea 同口径
  const keptRings = rings.filter((r, i) => i === 0 || r.area >= 0.12);
  vertexCount += keptRings.reduce((s, r) => s + r.pts.length, 0);
  features.push({
    name,
    short: SHORT[name] ?? name.slice(0, 1),
    center: f.properties.centroid ?? f.properties.center,
    rings: keptRings,
  });
}

const out = {
  features,
  inset: inset
    .map((ring) => simplify(ring, 0.03).map(([lo, la]) => [round(lo), round(la)]))
    .filter((pts) => pts.length >= 4),
};
fs.writeFileSync('public/maps/china-map-data.json', JSON.stringify(out));
const kb = (fs.statSync('public/maps/china-map-data.json').size / 1024).toFixed(1);
console.log(`features: ${features.length}, vertices: ${vertexCount}, inset rings: ${inset.length}, size: ${kb} KB`);