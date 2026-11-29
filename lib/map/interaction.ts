import * as THREE from "three";

export function createPicker(
  camera: THREE.Camera,
  canvas: HTMLCanvasElement,
  meshes: THREE.Object3D[],
) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  return function pick(clientX: number, clientY: number): THREE.Object3D | null {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    // false：轮廓线是 mesh 子对象，不参与拾取
    const hits = raycaster.intersectObjects(meshes, false);
    return hits.length ? hits[0].object : null;
  };
}

export type PointerHandlers = {
  onTap: (clientX: number, clientY: number) => void;
  onDoubleTap: (clientX: number, clientY: number) => void;
  onHoverMove: (clientX: number, clientY: number) => void;
  onHoverEnd: () => void;
};

/** 拖拽 vs 点击状态机：>700ms 长按或 >5px 位移不算点击；hover 节流 50ms */
export function attachPointerHandlers(canvas: HTMLCanvasElement, handlers: PointerHandlers): () => void {
  let downAt = 0;
  let downX = 0;
  let downY = 0;
  let lastHover = 0;
  let lastTapAt = 0;
  let lastTapX = 0;
  let lastTapY = 0;

  const onDown = (e: PointerEvent) => {
    downAt = performance.now();
    downX = e.clientX;
    downY = e.clientY;
  };
  const onUp = (e: PointerEvent) => {
    if (performance.now() - downAt > 700) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
    const now = performance.now();
    if (now - lastTapAt < 320 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 12) {
      lastTapAt = 0;
      handlers.onDoubleTap(e.clientX, e.clientY);
      return;
    }
    lastTapAt = now;
    lastTapX = e.clientX;
    lastTapY = e.clientY;
    handlers.onTap(e.clientX, e.clientY);
  };
  const onMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - lastHover < 50) return;
    lastHover = now;
    handlers.onHoverMove(e.clientX, e.clientY);
  };
  const onLeave = () => handlers.onHoverEnd();

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  return () => {
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointerup", onUp);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerleave", onLeave);
  };
}