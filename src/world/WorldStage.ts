// Renders a generated World with instanced meshes on top of the shared
// dithered PixelStage. Orbit + drag, animated water / windmill / flag / clouds,
// and a grow-in when params or built flags change.
//
// Per-frame work allocates nothing: instance matrices and colors are written
// straight into typed arrays.
import * as THREE from 'three';
import { BOX, PixelStage, addLights, lambert, reducedMotion, type PixelStageOptions } from '../pixel/PixelStage';
import { COOL, ROLES, WARM, type Palette, type Role, type Sky } from '../pixel/palette';
import { MAX_VOXELS, MAX_WATER, MILL, generateWorld, type BuiltFlags, type Pt, type World } from './generate';
import type { PortraitParams } from '../engine/profile';

const GHOSTS = 700; // spare instances for voxels that shrink away
// Big enough for home lands too (src/home/land.ts), which are larger than the Pocket World.
export const STAGE_MAX_VOXELS = Math.max(MAX_VOXELS, 7000);
export const STAGE_MAX_WATER = Math.max(MAX_WATER, 2400);
const CAP = STAGE_MAX_VOXELS + GHOSTS;
const MAX_CLOUDS = 48;
const GROW_DUR = 0.34; // seconds a voxel takes to grow
const GROW_SPREAD = 0.3; // delay spread by height
const GHOST_DUR = 0.2;

const ROLE_INDEX: Record<Role, number> = { ink: 0, umber: 1, clay: 2, honey: 3, cream: 4, sage: 5, moss: 6, sea: 7 };
const I_SEA = ROLE_INDEX.sea;
const I_CREAM = ROLE_INDEX.cream;

const easeOutBack = (u: number) => {
  const c1 = 1.25;
  const v = u - 1;
  return 1 + (c1 + 1) * v * v * v + c1 * v * v;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const vkey = (x: number, y: number, z: number) => (x + 64) | ((z + 64) << 8) | ((y + 16) << 16);
const wkey = (x: number, z: number) => (x + 64) | ((z + 64) << 8);
/** Small stable pseudo-random 0..1 from a voxel key. */
const jitter = (k: number) => {
  let x = Math.imul(k, 2654435761);
  x ^= x >>> 15;
  return ((x >>> 0) % 1000) / 1000;
};

export interface WorldStageOptions extends PixelStageOptions {
  /** Camera elevation above the horizon, radians. Lower reads more like a diorama. */
  elevation?: number;
  /** Breathing room around the island, 1 = none. */
  pad?: number;
  /** Starting turn of the camera, radians. */
  az?: number;
  /** Let the player drag to turn the island. */
  interactive?: boolean;
  /** Turn slowly on its own (never when reduced motion is on). */
  spin?: boolean;
  /** Grow the first world in. Later changes always animate. */
  animateIn?: boolean;
}

export class WorldStage extends PixelStage {
  world: World | null = null;
  /** Called (throttled) when the camera or the anchors moved on screen. */
  onView: (() => void) | null = null;

  protected opt: Required<Pick<WorldStageOptions, 'pad' | 'interactive' | 'spin' | 'animateIn'>>;
  protected still: boolean;
  private mq: MediaQueryList | null = null;
  private onMq = () => this.setStill(reducedMotion());

  // camera
  protected az: number;
  protected el = 0.5;
  // framing: the camera turns around the middle of the island's footprint and the view is
  // sized from the footprint radius and the height, so no turn angle ever crops it
  protected rad = 11;
  protected halfY = 6;
  protected target = new THREE.Vector3(0, 3, 0);
  protected wantX = 0;
  protected wantY = 3;
  protected wantZ = 0;
  protected wantRad = 11;
  protected wantHalfY = 6;
  protected dragUntil = 0;
  private lastAz = 1e9;
  protected viewDirty = true;
  protected tmp = new THREE.Vector3();

  // palette (mutated in place)
  protected pal: Palette;
  private cool: Palette;
  private warm: Palette;
  private sky: Sky;
  protected roleRGB = new Float32Array(ROLES.length * 3);
  private warmthShown = 0.5;
  private warmthWant = 0.5;
  private plainShown = 1;
  private plainWant = 1;
  private sc1 = new THREE.Color();
  private sc2 = new THREE.Color();
  private lightCool = new THREE.Color(0xf1f6f4);
  private lightWarm = new THREE.Color(0xfff2dc);
  protected lights: ReturnType<typeof addLights>;

  // solid voxels
  private solid: THREE.InstancedMesh;
  private nSolid = 0; // real voxels
  private nTotal = 0; // real + fading ghosts
  private vx = new Float32Array(CAP);
  private vy = new Float32Array(CAP);
  private vz = new Float32Array(CAP);
  private vStart = new Float32Array(CAP);
  private vRole = new Uint8Array(CAP);
  private vJit = new Float32Array(CAP);
  private vGhost = new Uint8Array(CAP);
  private prevVox = new Map<number, number>();
  private growUntil = 0;
  private colorsDirty = true;

  // water
  private water: THREE.InstancedMesh;
  private nWater = 0;
  private wx = new Float32Array(STAGE_MAX_WATER);
  private wz = new Float32Array(STAGE_MAX_WATER);
  private wShore = new Uint8Array(STAGE_MAX_WATER);
  private wStart = new Float32Array(STAGE_MAX_WATER);
  private prevWater = new Set<number>();
  private waterBase = I_SEA;
  private waterFoam = true;
  private waterDirty = true;
  private waterAnimUntil = 0;
  private solidDirty = true;

  // clouds
  protected cloudMesh: THREE.InstancedMesh;
  private clouds: World['clouds'] = [];
  private cloudAmt = 0;
  private cloudWant = 0;

  // windmill + flag (small meshes)
  private millG = new THREE.Group();
  private hub = new THREE.Group();
  private flagG = new THREE.Group();
  private flagParts: THREE.Mesh[] = [];
  private bladeMat = lambert();
  private hubMat = lambert();
  private flagMat = lambert();
  private millAmt = 0;
  private millWant = 0;
  private millShowAt = 0;
  private flagAmt = 0;
  private flagWant = 0;
  private flagShowAt = 0;
  private flagBase = new THREE.Vector3();

  // animation phases and smoothed speeds
  private spW = 0;
  private spM = 0;
  private spF = 0;
  private spC = 0;
  private tgtW = 0;
  private tgtM = 0;
  private tgtF = 0;
  private tgtC = 0;
  private phW = 0;
  private angM = 0;
  private phF = 0.6;
  private xC = 0;

  private lastKey = '';
  protected cleanup: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement, o: WorldStageOptions = {}) {
    super(canvas, { px: o.px ?? 3, strength: o.strength });
    this.el = o.elevation ?? 0.5;
    this.opt = { pad: o.pad ?? 1.08, interactive: o.interactive ?? true, spin: o.spin ?? true, animateIn: o.animateIn ?? true };
    this.az = o.az ?? 0.62;
    this.still = reducedMotion();

    this.cool = {} as Palette;
    this.warm = {} as Palette;
    this.pal = {} as Palette;
    for (const k of ROLES) {
      this.cool[k] = new THREE.Color(COOL[k]);
      this.warm[k] = new THREE.Color(WARM[k]);
      this.pal[k] = new THREE.Color();
    }
    this.sky = { top: new THREE.Color(), mid: new THREE.Color(), bot: new THREE.Color(), sunCol: new THREE.Color(), sun: [0.7, 0.55, 0.1] };

    this.lights = addLights(this.scene, 24);

    this.solid = new THREE.InstancedMesh(BOX, lambert(), CAP);
    this.solid.castShadow = true;
    this.solid.receiveShadow = true;
    this.solid.frustumCulled = false;
    this.solid.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    this.solid.count = 0;
    initMatrices(this.solid);

    this.water = new THREE.InstancedMesh(BOX, lambert(), STAGE_MAX_WATER);
    this.water.receiveShadow = true;
    this.water.frustumCulled = false;
    this.water.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(STAGE_MAX_WATER * 3), 3);
    this.water.count = 0;
    initMatrices(this.water);

    this.cloudMesh = new THREE.InstancedMesh(BOX, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x585040 }), MAX_CLOUDS);
    this.cloudMesh.castShadow = true;
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CLOUDS * 3), 3);
    this.cloudMesh.count = 0;
    initMatrices(this.cloudMesh);

    this.scene.add(this.solid, this.water, this.cloudMesh, this.millG, this.flagG);
    this.buildMill();
    this.buildFlag();

    this.setPaletteFor(0.5, 1);
    this.recolorAll();

    if (this.opt.interactive) this.bindDrag();
    if (typeof window !== 'undefined' && window.matchMedia) {
      this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.mq.addEventListener('change', this.onMq);
    }
    this.animate = !this.still;
  }

  // ------------------------------------------------------------ public API

  /** Generate and show a world for these params. Same inputs twice is a no-op. */
  setParams(params: PortraitParams, built: BuiltFlags, seed = ''): World {
    const key = `${params.shape}|${params.texture}|${params.warmth}|${params.edge}|${params.motion}|${+built.shape}${+built.texture}${+built.color}${+built.motion}|${seed}`;
    if (key === this.lastKey && this.world) return this.world;
    this.lastKey = key;
    return this.setWorld(generateWorld(params, built, seed));
  }

  /** Use other palette moods (for example a biome's). Colors are hex strings per role. */
  setPaletteSource(cool: Record<Role, string>, warm: Record<Role, string>): void {
    for (const k of ROLES) {
      this.cool[k].set(cool[k]);
      this.warm[k].set(warm[k]);
    }
    this.setPaletteFor(this.warmthShown, this.plainShown);
    this.recolorAll();
  }

  /** Show an already generated world. New or changed voxels grow in; removed ones shrink away. */
  setWorld(w: World): World {
    const now = performance.now() / 1000;
    const animate = !this.still && (this.world !== null || this.opt.animateIn);
    const first = this.world === null;
    this.world = w;

    // --- solid voxels: diff against the last world
    const prev = this.prevVox;
    const next = new Map<number, number>();
    const n = Math.min(w.voxels.length, STAGE_MAX_VOXELS);
    for (let i = 0; i < n; i++) {
      const v = w.voxels[i];
      const r = ROLE_INDEX[v.role];
      const k = vkey(v.x, v.y, v.z);
      next.set(k, r);
      this.vx[i] = v.x;
      this.vy[i] = v.y;
      this.vz[i] = v.z;
      this.vRole[i] = r;
      this.vJit[i] = v.j;
      this.vGhost[i] = 0;
      const same = prev.get(k) === r;
      this.vStart[i] = !animate || same ? -1e3 : now + (v.y + 3) * (GROW_SPREAD / 18) + jitter(k) * 0.07;
    }
    this.nSolid = n;
    let g = 0;
    if (animate) {
      for (const [k, r] of prev) {
        if (next.has(k) || g >= GHOSTS) continue;
        const i = n + g++;
        this.vx[i] = (k & 255) - 64;
        this.vz[i] = ((k >> 8) & 255) - 64;
        this.vy[i] = ((k >> 16) & 255) - 16;
        this.vRole[i] = r;
        this.vJit[i] = 1;
        this.vGhost[i] = 1;
        this.vStart[i] = now;
      }
    }
    this.nTotal = n + g;
    this.prevVox = next;
    this.solid.count = this.nTotal;
    this.growUntil = animate ? now + GROW_SPREAD + GROW_DUR + 0.1 : 0;
    this.colorsDirty = true;

    // --- water
    const nw = Math.min(w.water.length, STAGE_MAX_WATER);
    const nextW = new Set<number>();
    for (let i = 0; i < nw; i++) {
      const t = w.water[i];
      const k = wkey(t.x, t.z);
      nextW.add(k);
      this.wx[i] = t.x;
      this.wz[i] = t.z;
      this.wShore[i] = t.shore ? 1 : 0;
      this.wStart[i] = !animate || this.prevWater.has(k) ? -1e3 : now + 0.2 + jitter(k) * 0.25;
    }
    this.nWater = nw;
    this.prevWater = nextW;
    this.water.count = nw;
    this.waterBase = ROLE_INDEX[w.waterRole];
    this.waterFoam = !w.clay;
    this.waterDirty = true;
    this.waterAnimUntil = animate ? now + 0.8 : 0;
    this.solidDirty = true;

    // --- windmill, flag, clouds
    if (w.mill) {
      this.hub.position.set(w.mill.x, w.mill.y, w.mill.z);
      this.millWant = 1;
      this.millShowAt = animate ? now + 0.55 : 0;
    } else this.millWant = 0;
    if (w.flag) {
      this.flagBase.set(w.flag.x, w.flag.y, w.flag.z);
      this.flagWant = 1;
      this.flagShowAt = animate ? now + 0.55 : 0;
    } else this.flagWant = 0;
    if (w.clouds.length) {
      this.clouds = w.clouds;
      this.cloudMesh.count = Math.min(w.clouds.length, MAX_CLOUDS);
      this.cloudWant = 1;
    } else this.cloudWant = 0;

    // --- motion speeds, light, camera
    this.tgtW = w.motion.water;
    this.tgtM = w.motion.mill;
    this.tgtF = w.motion.flag;
    this.tgtC = w.motion.cloud;
    this.warmthWant = w.warmth;
    this.plainWant = w.plainSky ? 1 : 0;
    this.frameWorld(w);
    if (first) {
      // the very first world: start framed, do not drift in from a default view
      this.target.set(this.wantX, this.wantY, this.wantZ);
      this.rad = this.wantRad;
      this.halfY = this.wantHalfY;
      this.fitCam();
    }

    if (this.still) this.snap();
    this.viewDirty = true;
    this.dirty = true;
    return w;
  }

  /** Finish every animation right now (used before exporting a picture). */
  settle(): void {
    this.snap();
    this.dirty = true;
  }

  /** A PNG of the current view, as a data URL, for sharing. */
  toPNG(): string {
    this.settle();
    this.draw();
    return this.canvas.toDataURL('image/png');
  }

  /** Project a world point to CSS pixels in the canvas, without allocating. */
  projectInto(p: Pt, out: { x: number; y: number }): void {
    const v = this.tmp.set(p.x, p.y, p.z).project(this.cam);
    out.x = (v.x * 0.5 + 0.5) * this.cssW;
    out.y = (1 - (v.y * 0.5 + 0.5)) * this.cssH;
  }

  get azimuth(): number {
    return this.az;
  }

  dispose(): void {
    this.cleanup.forEach((f) => f());
    this.cleanup = [];
    this.mq?.removeEventListener('change', this.onMq);
    this.onView = null;
    this.solid.dispose();
    this.water.dispose();
    this.cloudMesh.dispose();
    for (const m of [this.solid.material, this.water.material, this.cloudMesh.material, this.bladeMat, this.hubMat, this.flagMat]) {
      (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
    }
    this.lights.sun.shadow.dispose();
    super.dispose();
    this.renderer.forceContextLoss();
  }

  // -------------------------------------------------------------- internals

  protected override onResize(_aspect: number): void {
    this.fitCam();
    this.viewDirty = true;
  }

  private setStill(v: boolean) {
    this.still = v;
    this.animate = !v;
    if (v) this.snap();
    this.dirty = true;
  }

  /** Jump every animation to its end state. */
  private snap() {
    for (let i = 0; i < this.nSolid; i++) this.vStart[i] = -1e3;
    for (let i = 0; i < this.nWater; i++) this.wStart[i] = -1e3;
    this.nTotal = this.nSolid;
    this.solid.count = this.nSolid;
    this.growUntil = 0;
    this.millShowAt = 0;
    this.flagShowAt = 0;
    this.millAmt = this.millWant;
    this.flagAmt = this.flagWant;
    this.cloudAmt = this.cloudWant;
    this.spW = this.tgtW;
    this.spM = this.tgtM;
    this.spF = this.tgtF;
    this.spC = this.tgtC;
    this.warmthShown = this.warmthWant;
    this.plainShown = this.plainWant;
    this.target.set(this.wantX, this.wantY, this.wantZ);
    this.rad = this.wantRad;
    this.halfY = this.wantHalfY;
    this.setPaletteFor(this.warmthShown, this.plainShown);
    this.recolorAll();
    this.writeSolid(1e9);
    this.writeWater(1e9);
    this.writeParts(1e9);
    this.fitCam();
    this.placeCam();
    this.viewDirty = true;
  }

  private bindDrag() {
    const cv = this.canvas;
    let down = false;
    let lx = 0;
    const onDown = (e: PointerEvent) => {
      down = true;
      lx = e.clientX;
      try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      this.az -= (e.clientX - lx) * 0.011;
      lx = e.clientX;
      this.dragUntil = performance.now() / 1000 + 2.5;
      this.dirty = true;
    };
    const onUp = () => { down = false; };
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    this.cleanup.push(() => {
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
    });
  }

  /** Work out where the camera should look and how big the view must be for this world. */
  protected frameWorld(w: World) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = -1e9;
    for (const v of w.voxels) {
      if (v.x < x0) x0 = v.x;
      if (v.x > x1) x1 = v.x;
      if (v.z < z0) z0 = v.z;
      if (v.z > z1) z1 = v.z;
      if (v.y > y1) y1 = v.y;
    }
    if (x0 > x1) { x0 = x1 = z0 = z1 = y1 = 0; }
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    let r = 0;
    for (const v of w.voxels) r = Math.max(r, Math.hypot(v.x - cx, v.z - cz));
    // top of the tallest thing: terrain, windmill blades, flag. Never below a medium peak so a
    // flat world does not zoom in hard and then jump back out when peaks are built.
    let top = y1 + 1;
    if (w.mill) top = Math.max(top, w.mill.y + MILL.bladeIn + MILL.blade + 0.3);
    if (w.flag) top = Math.max(top, w.flag.y + 2);
    top = Math.max(top, 9);
    const bottom = -3.5;
    this.wantX = cx;
    this.wantZ = cz;
    this.wantY = (top + bottom) / 2;
    this.wantRad = r + 1;
    this.wantHalfY = (top - bottom) / 2;
  }

  protected fitCam() {
    if (!this.cssW) return;
    const c = this.cam as THREE.OrthographicCamera;
    const asp = this.cssW / this.cssH;
    // height of the turned island on screen, and its width (a circle, so it never changes)
    const needH = 2 * (this.rad * Math.sin(this.el) + this.halfY * Math.cos(this.el));
    const needW = 2 * this.rad;
    const H = Math.max(needH, needW / asp) * this.opt.pad;
    c.left = (-H * asp) / 2;
    c.right = (H * asp) / 2;
    c.top = H / 2;
    c.bottom = -H / 2;
    c.updateProjectionMatrix();
  }

  protected placeCam() {
    const D = 60;
    const t = this.target;
    const c = this.cam;
    c.position.set(t.x + D * Math.cos(this.el) * Math.sin(this.az), t.y + D * Math.sin(this.el), t.z + D * Math.cos(this.el) * Math.cos(this.az));
    c.lookAt(t);
    const la = this.az - 1.0;
    const le = 0.95;
    const L = this.lights.sun;
    L.position.set(t.x + 40 * Math.cos(le) * Math.sin(la), t.y + 40 * Math.sin(le), t.z + 40 * Math.cos(le) * Math.cos(la));
    L.target.position.copy(t);
    L.target.updateMatrixWorld();
    c.updateMatrixWorld();
  }

  /** Palette, sky and sun light for a warmth (0..1) and a "plain sky" amount. In place. */
  /** Called after the palette changes, so subclasses can recolor what they draw. */
  protected onPalette(): void {}

  private setPaletteFor(f: number, plain: number) {
    const { pal, cool, warm, sky, sc1, sc2 } = this;
    for (let i = 0; i < ROLES.length; i++) {
      const k = ROLES[i];
      pal[k].lerpColors(cool[k], warm[k], f);
      this.roleRGB[i * 3] = pal[k].r;
      this.roleRGB[i * 3 + 1] = pal[k].g;
      this.roleRGB[i * 3 + 2] = pal[k].b;
    }
    const c = pal.cream;
    // same recipe as skyFor() in pixel/palette.ts, without allocating
    sc1.copy(c).lerp(pal.sea, 0.1);
    sc2.copy(c).lerp(pal.honey, 0.3);
    sky.top.copy(sc1).lerp(sc2, f);
    sc1.copy(pal.sea).lerp(c, 0.52);
    sc2.copy(pal.honey).lerp(c, 0.12);
    sky.mid.copy(sc1).lerp(sc2, f);
    sc1.copy(pal.clay).lerp(c, 0.6);
    sc2.copy(pal.clay).lerp(pal.honey, 0.55);
    sky.bot.copy(sc1).lerp(sc2, f);
    sc1.copy(pal.clay).lerp(c, 0.45);
    sky.sunCol.copy(sc1).lerp(c, f);
    sky.sun[0] = lerp(lerp(0.76, 0.74, f), 0.5, plain);
    sky.sun[1] = lerp(lerp(0.6, 0.5, f), 0.5, plain);
    sky.sun[2] = lerp(lerp(0.07, 0.095, f), 0.001, plain);
    if (plain > 0) {
      sky.top.lerp(c, plain);
      sky.mid.lerp(c, plain);
      sc1.copy(c).lerp(pal.honey, 0.35);
      sky.bot.lerp(sc1, plain);
      sky.sunCol.lerp(c, plain);
    }
    this.lights.sun.color.lerpColors(this.lightCool, this.lightWarm, f);
    this.bladeMat.color.copy(pal.cream);
    this.hubMat.color.copy(pal.umber);
    this.flagMat.color.copy(pal.clay);
    (this.cloudMesh.material as THREE.MeshLambertMaterial).color.copy(pal.cream);
    this.setPalette(pal, sky);
    this.colorsDirty = true;
    this.waterDirty = true;
    this.onPalette();
  }

  /** Voxel and cloud instance colors from the current palette. */
  private recolorAll() {
    const a = this.solid.instanceColor!.array as Float32Array;
    const rgb = this.roleRGB;
    for (let i = 0; i < this.nTotal; i++) {
      const r = this.vRole[i] * 3;
      const j = this.vJit[i];
      a[i * 3] = rgb[r] * j;
      a[i * 3 + 1] = rgb[r + 1] * j;
      a[i * 3 + 2] = rgb[r + 2] * j;
    }
    this.solid.instanceColor!.needsUpdate = true;
    const ca = this.cloudMesh.instanceColor!.array as Float32Array;
    for (let i = 0; i < MAX_CLOUDS; i++) {
      ca[i * 3] = rgb[I_CREAM * 3];
      ca[i * 3 + 1] = rgb[I_CREAM * 3 + 1];
      ca[i * 3 + 2] = rgb[I_CREAM * 3 + 2];
    }
    this.cloudMesh.instanceColor!.needsUpdate = true;
    this.colorsDirty = false;
  }

  /** Write voxel matrices for time `now`. Returns true while something is still growing. */
  private writeSolid(now: number): boolean {
    const m = this.solid.instanceMatrix.array as Float32Array;
    let busy = false;
    let i = 0;
    for (; i < this.nTotal; i++) {
      const o = i * 16;
      const st = this.vStart[i];
      let s = 1;
      if (this.vGhost[i]) {
        const u = (now - st) / GHOST_DUR;
        s = u >= 1 ? 0 : 1 - u * u;
        if (u < 1) busy = true;
      } else if (st > -1) {
        const u = (now - st) / GROW_DUR;
        if (u < 1) {
          busy = true;
          s = u <= 0 ? 0 : easeOutBack(u);
        }
      }
      m[o] = m[o + 5] = m[o + 10] = s;
      m[o + 12] = this.vx[i];
      m[o + 13] = this.vy[i] + 0.5 * s;
      m[o + 14] = this.vz[i];
    }
    this.solid.instanceMatrix.needsUpdate = true;
    return busy;
  }

  private writeWater(now: number) {
    const m = this.water.instanceMatrix.array as Float32Array;
    const col = this.water.instanceColor!.array as Float32Array;
    const rgb = this.roleRGB;
    const ph = this.phW;
    const base = this.waterBase * 3;
    const cream = I_CREAM * 3;
    const foam = this.waterFoam;
    for (let i = 0; i < this.nWater; i++) {
      const o = i * 16;
      const x = this.wx[i];
      const z = this.wz[i];
      const st = this.wStart[i];
      let s = 1;
      if (st > -1) {
        const u = (now - st) / 0.3;
        s = u <= 0 ? 0 : u >= 1 ? 1 : easeOutBack(u);
      }
      m[o] = m[o + 5] = m[o + 10] = s;
      m[o + 12] = x;
      m[o + 13] = foam ? 0.04 + 0.07 * Math.sin(ph * 1.6 + x * 0.55 + z * 0.42) : 0.05;
      m[o + 14] = z;
      let c = base;
      if (foam) {
        const w = Math.sin(ph * 1.1 + x * 1.9 + z * 0.7) * Math.sin(ph * 0.8 - z * 1.7 + x * 0.5);
        if (w > 0.8 || (this.wShore[i] && Math.sin(ph * 1.8 + x * 0.9 + z * 0.8) > 0.25)) c = cream;
      }
      col[i * 3] = rgb[c];
      col[i * 3 + 1] = rgb[c + 1];
      col[i * 3 + 2] = rgb[c + 2];
    }
    this.water.instanceMatrix.needsUpdate = true;
    this.water.instanceColor!.needsUpdate = true;
  }

  private writeClouds() {
    const m = this.cloudMesh.instanceMatrix.array as Float32Array;
    const a = this.cloudAmt;
    const cl = this.clouds;
    for (let i = 0; i < this.cloudMesh.count; i++) {
      const c = cl[i];
      const x = ((c.cx + this.xC + 30) % 60) - 30;
      const o = i * 16;
      const s = c.sc * a;
      m[o] = s;
      m[o + 5] = s * 0.7;
      m[o + 10] = s;
      m[o + 12] = x + c.ox;
      m[o + 13] = c.y;
      m[o + 14] = c.cz + c.oz + x * 0.12;
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }

  /** Windmill, flag and clouds. */
  private writeParts(now: number) {
    // grow-in / shrink-out of the small meshes
    const stepAmt = (cur: number, want: number, showAt: number) =>
      want > cur ? (now < showAt ? cur : Math.min(want, cur + 0.12)) : Math.max(want, cur - 0.2);
    this.millAmt = now >= 1e8 ? this.millWant : stepAmt(this.millAmt, this.millWant, this.millShowAt);
    this.flagAmt = now >= 1e8 ? this.flagWant : stepAmt(this.flagAmt, this.flagWant, this.flagShowAt);
    this.cloudAmt = now >= 1e8 ? this.cloudWant : stepAmt(this.cloudAmt, this.cloudWant, 0);
    this.millG.visible = this.millAmt > 0.01;
    this.flagG.visible = this.flagAmt > 0.01;
    if (this.millG.visible) {
      const a = easeOutBack(Math.min(1, this.millAmt));
      this.hub.scale.set(a, a, a);
      this.hub.rotation.z = -this.angM;
    }
    if (this.flagG.visible) {
      const a = easeOutBack(Math.min(1, this.flagAmt));
      const b = this.flagBase;
      for (let i = 0; i < this.flagParts.length; i++) {
        const p = this.flagParts[i];
        const bx = b.x + 0.95 + i * 0.9;
        const by = b.y + 0.5;
        p.position.set(bx, by + Math.sin(this.phF + i * 0.9) * 0.28 * (1 + i * 0.4) * a, b.z);
        p.scale.set(0.95 * a, 0.8 * a, 0.3 * a);
      }
    }
    this.writeClouds();
  }

  private buildMill() {
    for (let k = 0; k < 4; k++) {
      const pv = new THREE.Group();
      pv.rotation.z = (k * Math.PI) / 2;
      const bl = new THREE.Mesh(BOX, this.bladeMat);
      bl.scale.set(0.9, MILL.blade, 0.34);
      bl.position.y = MILL.bladeIn + MILL.blade / 2;
      bl.castShadow = true;
      pv.add(bl);
      this.hub.add(pv);
    }
    const hubM = new THREE.Mesh(BOX, this.hubMat);
    hubM.scale.set(0.9, 0.9, 0.6);
    this.hub.add(hubM);
    this.millG.add(this.hub);
    this.millG.visible = false;
  }

  private buildFlag() {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(BOX, this.flagMat);
      m.castShadow = true;
      this.flagG.add(m);
      this.flagParts.push(m);
    }
    this.flagG.visible = false;
  }

  override update(t: number, dt: number): void {
    const now = performance.now() / 1000;
    const still = this.still;
    void t;
    if (!still && this.opt.spin && now > this.dragUntil) this.az += dt * 0.17;

    // camera easing
    const k = still ? 1 : Math.min(1, dt * 3);
    const dx = this.wantX - this.target.x;
    const dy = this.wantY - this.target.y;
    const dz = this.wantZ - this.target.z;
    const dr = this.wantRad - this.rad;
    const dh = this.wantHalfY - this.halfY;
    if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002 || Math.abs(dz) > 0.002 || Math.abs(dr) > 0.002 || Math.abs(dh) > 0.002) {
      this.target.x += dx * k;
      this.target.y += dy * k;
      this.target.z += dz * k;
      this.rad += dr * k;
      this.halfY += dh * k;
      this.fitCam();
      this.viewDirty = true;
    }

    // light
    if (Math.abs(this.warmthWant - this.warmthShown) > 0.002 || Math.abs(this.plainWant - this.plainShown) > 0.002) {
      const kk = still ? 1 : Math.min(1, dt * 3.5);
      this.warmthShown += (this.warmthWant - this.warmthShown) * kk;
      this.plainShown += (this.plainWant - this.plainShown) * kk;
      this.setPaletteFor(this.warmthShown, this.plainShown);
    }

    // speeds ease toward their targets, phases accumulate (no jumps when a slider moves)
    if (!still) {
      const ks = Math.min(1, dt * 2.5);
      this.spW += (this.tgtW - this.spW) * ks;
      this.spM += (this.tgtM - this.spM) * ks;
      this.spF += (this.tgtF - this.spF) * ks;
      this.spC += (this.tgtC - this.spC) * ks;
      this.phW += dt * this.spW;
      this.angM += dt * this.spM;
      this.phF += dt * this.spF;
      this.xC += dt * this.spC;
    }

    // voxels
    let busy = false;
    if (this.growUntil > 0 || this.solidDirty) {
      busy = this.writeSolid(now);
      this.solidDirty = false;
      if (!busy && now > this.growUntil) {
        // all grown: drop the fading ghosts
        this.nTotal = this.nSolid;
        this.solid.count = this.nSolid;
        this.growUntil = 0;
        this.writeSolid(now);
        this.colorsDirty = true;
      }
    }
    if (this.colorsDirty) this.recolorAll();
    if (this.waterDirty || this.spW > 0.001 || now < this.waterAnimUntil) {
      this.writeWater(now);
      this.waterDirty = this.spW > 0.001 && !still;
    }
    this.writeParts(now);

    this.placeCam();

    if (this.onView && (this.viewDirty || Math.abs(this.az - this.lastAz) > 0.008)) {
      this.lastAz = this.az;
      this.viewDirty = false;
      this.onView();
    }
  }
}

/** Fill instance matrices with identity so only translation/scale need writing. */
function initMatrices(mesh: THREE.InstancedMesh) {
  const a = mesh.instanceMatrix.array as Float32Array;
  for (let i = 0; i < mesh.count || i * 16 < a.length; i++) {
    const o = i * 16;
    if (o >= a.length) break;
    a[o] = a[o + 5] = a[o + 10] = a[o + 15] = 1;
  }
}
