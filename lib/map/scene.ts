import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { MapRegionStat } from "@/lib/types";
import { loadMapData } from "./data";
import { buildProvinceGeometry, buildOutline } from "./geometry";
import {
  terrainHeight,
  terrainColor,
  dialectColor,
  makePaperTexture,
  makeProvinceMaterials,
  makeProvinceOutlineMaterial,
  BORDER_OPACITY,
  SELECTED_BORDER_OPACITY,
} from "./materials";
import { provinceElevation } from "./elevation";
import { toWorldXZ, ringBounds } from "./projection";
import { projectPoint, lodLevel, hiddenLabels } from "./labels";
import { createPicker, attachPointerHandlers } from "./interaction";
import type { MapScene, SceneOptions, MapDataFeature, LabelEntry } from "./types";

const VIEW_DIR = new THREE.Vector3(0, 0.95, 0.55).normalize();
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

type Province = {
  feature: MapDataFeature;
  regionId: string | null;
  count: number;
  height: number;
  elevation: number;
  area: number;
  sizeX: number;
  sizeZ: number;
  mesh: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  sideMat: THREE.MeshStandardMaterial;
  outlineMat: THREE.LineBasicMaterial;
  lift: number;
  liftTarget: number;
  top: THREE.Vector3;
  labelEl: HTMLDivElement;
  countEl: HTMLSpanElement;
  labelW: number;
  labelH: number;
};

type Fly = {
  t0: number;
  ms: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTgt: THREE.Vector3;
  toTgt: THREE.Vector3;
};

export async function createMapScene(canvas: HTMLCanvasElement, opts: SceneOptions): Promise<MapScene> {
  const startAt = performance.now();
  const data = await loadMapData();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: opts.maxDpr <= 2,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.maxDpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = opts.shadows;
  // r187 已移除 PCFSoftShadowMap
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#f2ebdc");
  scene.fog = new THREE.Fog("#f2ebdc", 210, 330);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 400);

  // 光照按 π 量级给：直射 1.5 会把纸面染成水泥灰（附录 B）
  const hemi = new THREE.HemisphereLight(0xfffdf4, 0x9a8a6f, opts.shadows ? 1.15 : 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff5e2, 2.6);
  sun.position.set(-52, 46, 30);
  sun.castShadow = opts.shadows;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -52;
  sun.shadow.camera.right = 52;
  sun.shadow.camera.top = 52;
  sun.shadow.camera.bottom = -52;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.06;
  sun.shadow.autoUpdate = false;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xf3e7d7, 0.42);
  fill.position.set(40, 26, -40);
  scene.add(fill);

  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const paperTex = makePaperTexture(1024, "#f2ebdc", 0.035, true, anisotropy);
  paperTex.repeat.set(6, 4);

  // 地面不受光（Basic），另叠 ShadowMaterial 只接影子——纸感的关键
  const groundGeo = new THREE.PlaneGeometry(260, 190);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshBasicMaterial({ map: paperTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.07;
  scene.add(ground);
  const shadowCatcher = new THREE.Mesh(
    groundGeo,
    new THREE.ShadowMaterial({ color: 0x78503c, opacity: 0.18 }),
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = -0.05;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  const provinceGroup = new THREE.Group();
  scene.add(provinceGroup);
  const provinces: Province[] = [];
  const meshes: THREE.Mesh[] = [];
  const buildStart = performance.now();

  for (const feature of data.features) {
    const geometry = buildProvinceGeometry(feature);
    if (!geometry) continue;
    const bounds = ringBounds(feature.rings.map((r) => r.pts));
    const elevation = provinceElevation(feature.name);
    const [faceMat, sideMat] = makeProvinceMaterials(terrainColor(elevation));
    const mesh = new THREE.Mesh(geometry, [faceMat, sideMat]);
    mesh.name = feature.name;
    mesh.castShadow = opts.shadows;
    // 纸山侧壁不接阴影：PCF 在竖面采样呈竖向摩尔纹，靠圆肩法线塑造体积
    mesh.receiveShadow = false;
    mesh.scale.y = terrainHeight(elevation);

    // 省界描边作为 mesh 子对象，随省份高度与选中抬升一起变换
    const outlineMat = makeProvinceOutlineMaterial();
    mesh.add(buildOutline(feature, outlineMat));

    provinceGroup.add(mesh);
    meshes.push(mesh);

    const [cx, cz] = toWorldXZ(feature.center[0], feature.center[1]);
    const height = terrainHeight(elevation);

    const labelEl = document.createElement("div");
    labelEl.className = "map-label";
    const shortEl = document.createElement("span");
    shortEl.className = "map-label-short";
    shortEl.textContent = feature.short;
    const countEl = document.createElement("span");
    countEl.className = "map-label-count tnum";
    const fullEl = document.createElement("span");
    fullEl.className = "map-label-full";
    fullEl.textContent = feature.name;
    labelEl.append(shortEl, countEl, fullEl);
    opts.labelLayer.appendChild(labelEl);

    provinces.push({
      feature,
      regionId: null,
      count: 0,
      height,
      elevation,
      area: feature.rings[0]?.area ?? 0,
      sizeX: bounds.maxX - bounds.minX,
      sizeZ: bounds.maxZ - bounds.minZ,
      mesh,
      faceMat,
      sideMat,
      outlineMat,
      lift: 0,
      liftTarget: 0,
      top: new THREE.Vector3(cx, height + 1.5, cz),
      labelEl,
      countEl,
      labelW: 20,
      labelH: 20,
    });
  }
  const buildMs = performance.now() - buildStart;

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enableRotate = true;
  controls.minAzimuthAngle = -0.22;
  controls.maxAzimuthAngle = 0.22;
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle = 1.0;
  controls.minDistance = 16;
  controls.maxDistance = 170;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.9;
  controls.screenSpacePanning = true;

  const homeTarget = new THREE.Vector3();
  let homeDistance = 96;
  let userMoved = false;
  let selected: Province | null = null;
  let hovered: Province | null = null;
  let panelWidth = 0;
  let fly: Fly | null = null;
  let shadowDirty = true;
  let raf = 0;
  let destroyed = false;
  let firstFrameReported = false;
  let currentLod = -1;
  // 入场：各省纸盘依次拔起，配合水墨转场「拨云见日」
  const revealStart = performance.now();
  let revealActive = !opts.reducedMotion;
  const tmpVec = new THREE.Vector3();
  const projVec = new THREE.Vector3();

  function measureLabels() {
    for (const p of provinces) {
      p.labelW = p.labelEl.offsetWidth || 20;
      p.labelH = p.labelEl.offsetHeight || 20;
    }
  }

  function fitView() {
    const box = new THREE.Box3().setFromObject(provinceGroup);
    box.getCenter(homeTarget);
    homeTarget.y = 0;
    // 用各省真实顶面角点而非整体包围盒角点：盒角会把最大高度与最远边缘组合成悬空虚构点，导致取景偏远
    const corners: THREE.Vector3[] = [];
    for (const p of provinces) {
      for (const dx of [-p.sizeX / 2, p.sizeX / 2])
        for (const dz of [-p.sizeZ / 2, p.sizeZ / 2])
          corners.push(new THREE.Vector3(p.top.x + dx, p.height, p.top.z + dz));
    }
    let lo = 20;
    let hi = 260;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      camera.position.copy(homeTarget).addScaledVector(VIEW_DIR, mid);
      camera.updateMatrixWorld();
      const ok = corners.every((c) => {
        const p = c.clone().project(camera);
        return Math.abs(p.x) <= 0.93 && Math.abs(p.y) <= 0.93 && p.z < 1;
      });
      if (ok) hi = mid;
      else lo = mid;
    }
    homeDistance = hi;
    camera.position.copy(homeTarget).addScaledVector(VIEW_DIR, hi);
    controls.target.copy(homeTarget);
    camera.lookAt(homeTarget);
    controls.update();
  }

  function startFly(target: THREE.Vector3, dist: number, ms: number, dir?: THREE.Vector3) {
    const direction = dir ?? camera.position.clone().sub(controls.target).normalize();
    const duration = opts.reducedMotion ? 0 : ms;
    if (duration <= 0) {
      camera.position.copy(target).addScaledVector(direction, dist);
      controls.target.copy(target);
      camera.lookAt(target);
      controls.update();
      return;
    }
    fly = {
      t0: performance.now(),
      ms: duration,
      fromPos: camera.position.clone(),
      toPos: target.clone().addScaledVector(direction, dist),
      fromTgt: controls.target.clone(),
      toTgt: target.clone(),
    };
    controls.enabled = false;
  }

  function setSelected(p: Province | null) {
    if (selected === p) return;
    if (selected) selected.outlineMat.opacity = BORDER_OPACITY;
    selected = p;
    if (p) p.outlineMat.opacity = SELECTED_BORDER_OPACITY;
  }

  function flyToProvince(p: Province, ms: number, width: number) {
    setSelected(p);
    p.liftTarget = 0.18;
    panelWidth = width;
    const dist = clamp(Math.max(p.sizeX, p.sizeZ) * 2.6, 16, 90);
    const target = p.top.clone();
    target.y = p.height * 0.5;
    if (width > 0) {
      const rect = canvas.getBoundingClientRect();
      const zoomFactor = rect.height / (2 * Math.tan((camera.fov * Math.PI) / 360) * dist);
      target.x += width / 2 / zoomFactor;
    }
    startFly(target, dist, ms);
    shadowDirty = true;
  }

  function setHover(p: Province | null) {
    if (hovered === p) return;
    if (hovered && hovered !== selected) hovered.liftTarget = 0;
    hovered = p;
    if (p) p.liftTarget = 0.42;
    canvas.style.cursor = p ? "pointer" : "";
    opts.onHover(p?.regionId ?? null);
    shadowDirty = true;
  }

  const pick = createPicker(camera, canvas, meshes);
  const provinceOf = (obj: THREE.Object3D | null) => provinces.find((p) => p.mesh === obj) ?? null;

  const detachPointer = attachPointerHandlers(canvas, {
    onTap: (x, y) => {
      const p = provinceOf(pick(x, y));
      if (p?.regionId) opts.onSelect(p.regionId);
      else opts.onDeselect();
    },
    onDoubleTap: (x, y) => {
      const p = provinceOf(pick(x, y));
      if (p) {
        if (p.regionId) opts.onSelect(p.regionId);
        else flyToProvince(p, 640, 0);
      } else {
        const d = clamp(camera.position.distanceTo(controls.target) * 0.6, controls.minDistance, controls.maxDistance);
        startFly(controls.target.clone(), d, 480);
      }
    },
    onHoverMove: (x, y) => setHover(provinceOf(pick(x, y))),
    onHoverEnd: () => setHover(null),
  });

  const onKey = (e: KeyboardEvent) => {
    const pan = 2.4;
    switch (e.key) {
      case "+":
      case "=":
        api.dolly(0.78);
        break;
      case "-":
      case "_":
        api.dolly(1.28);
        break;
      case "ArrowLeft":
        controls.target.x -= pan;
        break;
      case "ArrowRight":
        controls.target.x += pan;
        break;
      case "ArrowUp":
        controls.target.z -= pan;
        break;
      case "ArrowDown":
        controls.target.z += pan;
        break;
      case "Escape":
        opts.onDeselect();
        break;
      default:
        return;
    }
    e.preventDefault();
  };
  canvas.addEventListener("keydown", onKey);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    opts.onContextLost?.();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);

  const onControlStart = () => {
    userMoved = true;
  };
  controls.addEventListener("start", onControlStart);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
    if (!selected && !userMoved) fitView();
    measureLabels();
    shadowDirty = true;
  }

  function setStats(stats: MapRegionStat[]) {
    const byKey = new Map(stats.map((s) => [s.mapKey, s]));
    for (const p of provinces) {
      const stat = byKey.get(p.feature.name) ?? null;
      p.regionId = stat?.regionId ?? null;
      p.count = stat?.count ?? 0;
      p.height = terrainHeight(p.elevation);
      p.mesh.scale.y = p.height;
      p.top.setY(p.height + 1.5);
      const color = p.count > 0 ? dialectColor() : terrainColor(p.elevation);
      p.faceMat.color.copy(color);
      p.sideMat.color.copy(color);
      p.countEl.textContent = p.count > 0 ? String(p.count) : "";
      p.labelEl.classList.toggle("is-empty", p.count === 0);
      p.labelEl.classList.toggle("is-dark", p.count > 0);
    }
    measureLabels();
    shadowDirty = true;
  }

  let prev = performance.now();
  function frame(now: number) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    const dt = clamp((now - prev) / 1000, 0, 0.05);
    prev = now;

    if (fly) {
      const k = clamp((now - fly.t0) / fly.ms, 0, 1);
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      camera.position.lerpVectors(fly.fromPos, fly.toPos, e);
      controls.target.lerpVectors(fly.fromTgt, fly.toTgt, e);
      camera.lookAt(controls.target);
      if (k >= 1) {
        fly = null;
        controls.enabled = true;
      }
    } else {
      controls.update();
    }

    if (revealActive) {
      let allDone = true;
      for (let i = 0; i < provinces.length; i++) {
        const p = provinces[i];
        const k = clamp((now - revealStart - i * 22) / 800, 0, 1);
        if (k < 1) allDone = false;
        const eased = 1 - Math.pow(1 - k, 3);
        p.mesh.scale.y = Math.max(0.001, p.height * eased);
      }
      shadowDirty = true;
      if (allDone) revealActive = false;
    }

    const liftK = opts.reducedMotion ? 1 : 1 - Math.pow(0.001, dt);
    for (const p of provinces) {
      if (Math.abs(p.lift - p.liftTarget) > 0.001) {
        p.lift = lerp(p.lift, p.liftTarget, liftK);
        p.mesh.position.y = p.lift;
        shadowDirty = true;
      }
    }

    const rect = { width: canvas.clientWidth, height: canvas.clientHeight };
    const dn = camera.position.distanceTo(controls.target) / homeDistance;
    const level = lodLevel(dn);
    if (level !== currentLod) {
      currentLod = level;
      opts.labelLayer.dataset.lod = String(level);
      measureLabels();
    }

    const entries: LabelEntry[] = [];
    for (const p of provinces) {
      tmpVec.copy(p.top);
      tmpVec.y += p.lift;
      const s = projectPoint(tmpVec, camera, rect, projVec);
      p.labelEl.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      entries.push({
        id: p.feature.name,
        x: s.x,
        y: s.y,
        behind: s.behind,
        width: p.labelW,
        height: p.labelH,
        priority: p === selected ? 1e9 : p.count * 1000 + p.area,
      });
    }
    const avoidRect = { width: rect.width - panelWidth, height: rect.height };
    const hidden = hiddenLabels(entries, avoidRect);
    for (const p of provinces) {
      p.labelEl.classList.toggle("is-hidden", hidden.has(p.feature.name));
    }

    if (shadowDirty && opts.shadows) {
      sun.shadow.needsUpdate = true;
      shadowDirty = false;
    }
    renderer.render(scene, camera);

    if (!firstFrameReported) {
      firstFrameReported = true;
      opts.onReady?.({ buildMs, firstFrameMs: performance.now() - startAt });
    }
  }

  const api: MapScene = {
    setStats,
    flyToRegion(regionId, flyOpts) {
      const p = provinces.find((entry) => entry.regionId === regionId);
      if (p) flyToProvince(p, flyOpts?.ms ?? 760, flyOpts?.panelWidth ?? 0);
    },
    reset() {
      if (selected) {
        selected.liftTarget = 0;
        setSelected(null);
      }
      panelWidth = 0;
      userMoved = false;
      startFly(homeTarget.clone(), homeDistance, 640, VIEW_DIR);
      shadowDirty = true;
    },
    resize,
    dolly(factor) {
      const offset = camera.position.clone().sub(controls.target);
      const d = clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
      camera.position.copy(controls.target).add(offset.setLength(d));
      controls.update();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      detachPointer();
      canvas.removeEventListener("keydown", onKey);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      controls.removeEventListener("start", onControlStart);
      controls.dispose();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = (mesh as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      });
      paperTex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      opts.labelLayer.replaceChildren();
    },
  };

  resize();
  setStats([]);
  raf = requestAnimationFrame(frame);
  return api;
}