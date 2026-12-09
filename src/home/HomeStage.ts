// Renderer for the home builder and the shared home view. It extends the Pocket World
// stage (land, water, windmill, clouds, palette and camera easing) and adds:
// - fine voxels (0.5 units) for the house, props and furniture,
// - a roof that hides and walls that cut down when looking inside,
// - cell highlights for placing things,
// - picking: screen point -> land cell or interior cell,
// - its own pointer input: drag to turn, tap to pick, drag an item to move it.
//
// It knows nothing about catalogs or rules: src/home/design.ts turns a design
// into the plain voxel lists drawn here.
import * as THREE from 'three';
import { BOX, lambert } from '../pixel/PixelStage';
import type { Role } from '../pixel/palette';
import type { World } from '../world/generate';
import { WorldStage, type WorldStageOptions } from '../world/WorldStage';
import { FINE, type Land } from './types';

/** A fine voxel in world fine units (world position = value * FINE). */
export interface FineVoxel {
  x: number;
  y: number;
  z: number;
  role: Role;
}

export interface SceneHouse {
  /** Footprint in land cells. */
  x: number;
  z: number;
  w: number;
  d: number;
  /** World y (units) of the top of the floor. */
  floorY: number;
  /** Interior rectangle in land cells. */
  interior: { x: number; z: number; w: number; d: number };
  /** World fine y: in the inside view, body voxels above this are cut away. */
  cutY: number;
}

export interface BuiltScene {
  body: FineVoxel[];
  roof: FineVoxel[];
  items: { key: string; voxels: FineVoxel[] }[];
  house: SceneHouse;
}

export type View = 'land' | 'plot' | 'inside';

export interface Pick {
  /** Land cell under the point. */
  x: number;
  z: number;
  /** True when the pick was made against the house floor (inside view). */
  inside: boolean;
}

export interface HomeInput {
  /** Tap without dragging. */
  onTap?: (p: Pick) => void;
  /** Return true if a drag starting here should move something (the stage then reports moves). */
  canDrag?: (p: Pick) => boolean;
  onDragMove?: (p: Pick) => void;
  onDragEnd?: (p: Pick) => void;
}

const FINE_CAP = 22000;
const ROOF_CAP = 4000;
const HL_CAP = 64;
const ROLE_INDEX: Record<Role, number> = { ink: 0, umber: 1, clay: 2, honey: 3, cream: 4, sage: 5, moss: 6, sea: 7 };

export class HomeStage extends WorldStage {
  land: Land | null = null;
  private built: BuiltScene | null = null;
  private fine!: THREE.InstancedMesh;
  private roofMesh!: THREE.InstancedMesh;
  private hl!: THREE.InstancedMesh;
  private fineRole = new Uint8Array(FINE_CAP);
  private roofRole = new Uint8Array(ROOF_CAP);
  private nFine = 0;
  private nRoof = 0;
  private selKey: string | null = null;
  private ranges = new Map<string, [number, number]>();
  private view: View = 'land';
  private zoom = 1;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private input: HomeInput = {};
  private hlRoles: number[] = [];
  private basePx: number;
  /** Top centre of each placed item (world units), for name tags. */
  private tops = new Map<string, THREE.Vector3>();
  private tmpV = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, o: WorldStageOptions = {}) {
    super(canvas, { ...o, interactive: false, spin: false });
    this.basePx = this.px;
    this.fine = this.makeMesh(FINE_CAP, true);
    this.roofMesh = this.makeMesh(ROOF_CAP, true);
    this.hl = this.makeMesh(HL_CAP, false);
    this.scene.add(this.fine, this.roofMesh, this.hl);
    this.bindInput();
    this.onPalette();
  }

  // ------------------------------------------------------------ public API

  /** Show a land (from src/home/land.ts). */
  setLand(world: World, land: Land): void {
    this.land = land;
    this.setWorld(world);
    this.applyView();
  }

  /** Show the house, props and furniture. Cheap enough to call on every change. */
  setBuilt(b: BuiltScene): void {
    this.built = b;
    this.tops.clear();
    for (const it of b.items) {
      if (!it.voxels.length) continue;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = -Infinity;
      for (const v of it.voxels) {
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x + 1);
        z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z + 1);
        y1 = Math.max(y1, v.y + 1);
      }
      this.tops.set(it.key, new THREE.Vector3(((x0 + x1) / 2) * FINE, y1 * FINE, ((z0 + z1) / 2) * FINE));
    }
    this.writeBuilt();
    this.applyView();
  }

  setInput(i: HomeInput): void {
    this.input = i;
  }

  /** Lift and bob one item (by key), or none. */
  select(key: string | null): void {
    this.selKey = key;
    this.writeBuilt();
  }

  /** Flat tiles on cells, e.g. where an item would go. ok = sea tiles, not ok = clay tiles. */
  highlight(cells: { x: number; z: number; y: number }[], ok: boolean): void {
    const m = this.hl.instanceMatrix.array as Float32Array;
    const n = Math.min(cells.length, HL_CAP);
    this.hlRoles = [];
    for (let i = 0; i < n; i++) {
      const c = cells[i];
      const o = i * 16;
      m.fill(0, o, o + 16);
      m[o] = 0.92;
      m[o + 5] = 0.1;
      m[o + 10] = 0.92;
      m[o + 15] = 1;
      m[o + 12] = c.x + 0.5;
      m[o + 13] = c.y + 0.06;
      m[o + 14] = c.z + 0.5;
      this.hlRoles.push(ok ? ROLE_INDEX.sea : ROLE_INDEX.clay);
    }
    this.hl.count = n;
    this.hl.instanceMatrix.needsUpdate = true;
    this.recolor(this.hl, this.hlRoles);
    this.dirty = true;
  }

  /** Turn slowly on its own in the land view (never with reduced motion). */
  setSpin(v: boolean): void {
    this.opt.spin = v;
    this.dirty = true;
  }

  setView(v: View): void {
    this.view = v;
    this.applyView();
  }

  /** Zoom in (> 1) or out (< 1), within limits. */
  zoomBy(f: number): void {
    this.zoom = Math.min(3, Math.max(0.7, this.zoom * f));
    this.fitCam();
    this.dirty = true;
  }

  /** Back to the front-right angle the land keeps clear of tall things. */
  faceFront(): void {
    this.az = 0.62;
    this.dirty = true;
  }

  turnBy(rad: number): void {
    this.az += rad;
    this.dirty = true;
  }

  /** Where each placed item's top centre is on screen (CSS pixels), for name tags. */
  itemLabels(prefix = ''): { key: string; x: number; y: number }[] {
    if (!this.cssW) return [];
    const out: { key: string; x: number; y: number }[] = [];
    for (const [key, p] of this.tops) {
      if (!key.startsWith(prefix)) continue;
      const v = this.tmpV.copy(p).project(this.cam);
      if (v.x < -1 || v.x > 1 || v.y < -1 || v.y > 1) continue;
      out.push({ key, x: ((v.x + 1) / 2) * this.cssW, y: ((1 - v.y) / 2) * this.cssH });
    }
    return out;
  }

  /** The land or floor cell under a point in CSS pixels of the canvas. */
  pickAt(cssX: number, cssY: number): Pick | null {
    if (!this.land) return null;
    this.ndc.set((cssX / this.cssW) * 2 - 1, -(cssY / this.cssH) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam);
    const { origin, direction } = this.ray.ray;
    const h = this.built?.house;
    const insideView = this.view === 'inside';
    if (h && insideView) {
      // against the house floor plane
      const t = (h.floorY - origin.y) / direction.y;
      if (t > 0) {
        const x = Math.floor(origin.x + direction.x * t);
        const z = Math.floor(origin.z + direction.z * t);
        const inRoom = x >= h.interior.x && x < h.interior.x + h.interior.w && z >= h.interior.z && z < h.interior.z + h.interior.d;
        if (inRoom || this.view === 'inside') return { x, z, inside: inRoom };
      }
    }
    // march the ray over the height field
    const L = this.land;
    const n = 2 * L.g;
    for (let t = 0; t < 400; t += 0.08) {
      const px = origin.x + direction.x * t;
      const py = origin.y + direction.y * t;
      const pz = origin.z + direction.z * t;
      const x = Math.floor(px);
      const z = Math.floor(pz);
      if (x < -L.g || x >= L.g || z < -L.g || z >= L.g) continue;
      const top = L.height[(x + L.g) * n + (z + L.g)];
      const ground = h && x >= h.x && x < h.x + h.w && z >= h.z && z < h.z + h.d ? h.floorY : top;
      if (py <= Math.max(ground, 0.5)) return { x, z, inside: false };
    }
    return null;
  }

  override dispose(): void {
    this.fine.dispose();
    this.roofMesh.dispose();
    this.hl.dispose();
    super.dispose();
  }

  // -------------------------------------------------------------- internals

  private makeMesh(cap: number, shadows: boolean): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(BOX, lambert(), cap);
    m.castShadow = shadows;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.count = 0;
    return m;
  }

  protected override onPalette(): void {
    // also called from the base constructor, before this class has set up its meshes
    if (!this.fine) return;
    this.recolor(this.fine, this.fineRole, this.nFine);
    this.recolor(this.roofMesh, this.roofRole, this.nRoof);
    this.recolor(this.hl, this.hlRoles);
  }

  private recolor(mesh: THREE.InstancedMesh, roles: ArrayLike<number>, n = roles.length): void {
    const col = mesh.instanceColor!.array as Float32Array;
    const rgb = this.roleRGB;
    for (let i = 0; i < n; i++) {
      const r = roles[i] * 3;
      col[i * 3] = rgb[r];
      col[i * 3 + 1] = rgb[r + 1];
      col[i * 3 + 2] = rgb[r + 2];
    }
    mesh.instanceColor!.needsUpdate = true;
    this.dirty = true;
  }

  private insideCut(): boolean {
    return this.view === 'inside';
  }

  /** Write the fine voxels: body (cut in the inside view), items (selected one lifted), roof (hidden inside). */
  private writeBuilt(): void {
    const b = this.built;
    if (!b) return;
    const m = this.fine.instanceMatrix.array as Float32Array;
    const cut = this.insideCut() ? b.house.cutY : Infinity;
    let i = 0;
    const put = (v: FineVoxel, lift: number) => {
      if (i >= FINE_CAP) return;
      const o = i * 16;
      m.fill(0, o, o + 16);
      m[o] = m[o + 5] = m[o + 10] = FINE;
      m[o + 15] = 1;
      m[o + 12] = (v.x + 0.5) * FINE;
      m[o + 13] = (v.y + 0.5) * FINE + lift;
      m[o + 14] = (v.z + 0.5) * FINE;
      this.fineRole[i] = ROLE_INDEX[v.role];
      i++;
    };
    for (const v of b.body) if (v.y <= cut) put(v, 0);
    this.ranges.clear();
    for (const it of b.items) {
      const start = i;
      const lift = it.key === this.selKey ? 0.3 : 0;
      for (const v of it.voxels) put(v, lift);
      this.ranges.set(it.key, [start, i]);
    }
    this.nFine = i;
    this.fine.count = i;
    this.fine.instanceMatrix.needsUpdate = true;

    const rm = this.roofMesh.instanceMatrix.array as Float32Array;
    let j = 0;
    if (!this.insideCut()) {
      for (const v of b.roof) {
        if (j >= ROOF_CAP) break;
        const o = j * 16;
        rm.fill(0, o, o + 16);
        rm[o] = rm[o + 5] = rm[o + 10] = FINE;
        rm[o + 15] = 1;
        rm[o + 12] = (v.x + 0.5) * FINE;
        rm[o + 13] = (v.y + 0.5) * FINE;
        rm[o + 14] = (v.z + 0.5) * FINE;
        this.roofRole[j] = ROLE_INDEX[v.role];
        j++;
      }
    }
    this.nRoof = j;
    this.roofMesh.count = j;
    this.roofMesh.instanceMatrix.needsUpdate = true;
    this.onPalette();
  }

  /** Point the camera for the current view. Uses the base stage's eased camera. */
  private applyView(): void {
    const b = this.built;
    if (this.view === 'inside' && b) {
      const r = b.house.interior;
      this.wantX = r.x + r.w / 2;
      this.wantZ = r.z + r.d / 2;
      this.wantY = b.house.floorY + 1;
      this.wantRad = Math.max(r.w, r.d) * 0.8 + 1.6;
      this.wantHalfY = 3;
      this.el = 0.95;
    } else if (this.view === 'plot' && b && this.land) {
      // the house and its yard, for building outside
      const p = this.land.plot;
      this.wantX = p.x + p.w / 2;
      this.wantZ = p.z + p.d / 2 + 1.5;
      this.wantY = p.y + 2.5;
      this.wantRad = Math.max(p.w, p.d) * 0.95 + 4;
      this.wantHalfY = 5;
      this.el = 0.62;
        } else if (this.world) {
      // whole land, as framed by the base stage
      this.frameWorld(this.world);
      this.el = 0.55;
    }
    // Close up, the dithered palette makes small things hard to read: use smooth
    // shading on objects (sky and outlines stay) and finer pixels inside.
    const close = this.built ? this.view : 'land';
    this.setClean(close === 'inside' ? 1 : close === 'plot' ? 0.55 : 0);
    this.setPixelSize(close === 'inside' ? Math.max(2, this.basePx - 1) : this.basePx);
    // clouds float at house height: only show them over the whole island
    this.cloudMesh.visible = this.view === 'land' || !this.built;
    this.writeBuilt();
    this.dirty = true;
  }

  protected override fitCam(): void {
    super.fitCam();
    if (this.zoom === 1 || !this.cssW) return;
    const c = this.cam as THREE.OrthographicCamera;
    c.left /= this.zoom;
    c.right /= this.zoom;
    c.top /= this.zoom;
    c.bottom /= this.zoom;
    c.updateProjectionMatrix();
  }

  private bindInput(): void {
    const cv = this.canvas;
    let down: { x: number; y: number; id: number; dragItem: boolean; moved: boolean } | null = null;
    let lx = 0;
    const pinch = new Map<number, { x: number; y: number }>();
    let pinchD = 0;
    const local = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.size === 2) {
        const [a, b] = [...pinch.values()];
        pinchD = Math.hypot(a.x - b.x, a.y - b.y);
        down = null;
        return;
      }
      const p = local(e);
      const pk = this.pickAt(p.x, p.y);
      down = { x: e.clientX, y: e.clientY, id: e.pointerId, dragItem: !!(pk && this.input.canDrag?.(pk)), moved: false };
      lx = e.clientX;
      try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    };
    const onMove = (e: PointerEvent) => {
      if (pinch.has(e.pointerId)) pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.size === 2) {
        const [a, b] = [...pinch.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchD > 0) this.zoomBy(d / pinchD);
        pinchD = d;
        return;
      }
      if (!down || e.pointerId !== down.id) return;
      if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) return;
      down.moved = true;
      if (down.dragItem) {
        const p = local(e);
        const pk = this.pickAt(p.x, p.y);
        if (pk) this.input.onDragMove?.(pk);
      } else {
        this.az -= (e.clientX - lx) * 0.011;
        this.dirty = true;
      }
      lx = e.clientX;
    };
    const onUp = (e: PointerEvent) => {
      pinch.delete(e.pointerId);
      if (pinch.size < 2) pinchD = 0;
      if (!down || e.pointerId !== down.id) return;
      const p = local(e);
      const pk = this.pickAt(p.x, p.y);
      if (pk) {
        if (!down.moved) this.input.onTap?.(pk);
        else if (down.dragItem) this.input.onDragEnd?.(pk);
      }
      down = null;
    };
    const onCancel = (e: PointerEvent) => {
      pinch.delete(e.pointerId);
      down = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    };
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onCancel);
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.style.touchAction = 'none';
    this.cleanup.push(() => {
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onCancel);
      cv.removeEventListener('wheel', onWheel);
    });
  }
}
