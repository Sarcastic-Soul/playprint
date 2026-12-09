// The Pump It scene: a balloon tied with a string to a little hand pump on a
// grass stage, a pile of voxel coins beside it, drifting clouds behind.
// All motion is computed from the clock `t` (seconds), so the shared 30 fps
// loop and manual frames give the same picture.
import * as THREE from 'three';
import { PixelStage, BOX, lambert, addLights, reducedMotion } from '../../pixel/PixelStage';
import { makePalette, mixColor, type Palette, type Role, type Sky } from '../../pixel/palette';
import { balloonShell, coinSlot, tonesFor, MAX_COINS, START_R, radiusFor, type BalloonShell } from './logic';

const KNOT_Y = 15.5;
const PUMP_X = -5.6;
const PUMP_Z = 1.2;
const NOZZLE = new THREE.Vector3(PUMP_X + 3.1, 8.4, PUMP_Z);
const STRING_N = 26;
const BALLOON_CAP = 2600;
const SHARD_MAX = 320;
const CONF_CAP = SHARD_MAX;
/** Pop shards live this long (seconds). */
const POP_S = 0.36;
const SHARD_SPEED = 46;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeOut = (p: number) => 1 - (1 - clamp(p, 0, 1)) ** 3;
const rnd = () => Math.random();
const clock = () => performance.now() / 1000;

interface Coin {
  slot: { x: number; y: number; z: number };
  from: THREE.Vector3;
  t0: number;
}

export function pumpSky(pal: Palette): Sky {
  return {
    top: mixColor(pal.cream, pal.sea, 0.5),
    mid: mixColor(pal.cream, pal.sea, 0.22),
    bot: mixColor(pal.cream, pal.honey, 0.3),
    sunCol: pal.cream.clone(),
    sun: [0.84, 0.9, 0.045],
  };
}

export class PumpStage extends PixelStage {
  readonly pal = makePalette(0.85);
  private readonly still = reducedMotion();
  private readonly mats = new Map<Role, THREE.MeshLambertMaterial>();
  private readonly lights: ReturnType<typeof addLights>;
  private readonly target = new THREE.Vector3(0, 18, 0);
  private viewH = 46;

  private readonly balloon: THREE.InstancedMesh;
  private readonly balloonGroup = new THREE.Group();
  private readonly handle = new THREE.Group();
  private readonly string: THREE.InstancedMesh;
  private readonly coinMesh: THREE.InstancedMesh;
  private readonly conf: THREE.InstancedMesh;
  private readonly clouds: THREE.InstancedMesh;
  private readonly cloudSeeds = [[2, 27, -14], [15, 36, -10], [-12, 40, -12]];

  private shellCache = new Map<number, BalloonShell>();
  private shell: BalloonShell | null = null;
  private shellKey = -1;
  private tones = tonesFor(0);

  // balloon state
  private pumps = 0;
  private rFrom = START_R;
  private rTo = START_R;
  private rT0 = -10;
  private pulseT0 = -10;
  private spawnT0 = -10;
  private hideT0 = -10;
  private hidden = false;
  private popT0 = -1;
  private popped = false;
  private shakeT0 = -10;
  private conVel: Float32Array = new Float32Array(CONF_CAP * 3);
  private conPos: Float32Array = new Float32Array(CONF_CAP * 3);
  private conRot: Float32Array = new Float32Array(CONF_CAP * 6);
  private conSize: Float32Array = new Float32Array(CONF_CAP);
  private conN = 0;
  private coins: Coin[] = [];
  private now = 0;
  private readonly coinColor = mixColor(this.pal.honey, this.pal.clay, 0.3);

  constructor(canvas: HTMLCanvasElement) {
    super(canvas, { px: 3 });
    const P = this.pal;
    this.setPalette(P, pumpSky(P));
    this.lights = addLights(this.scene, 24);
    this.lights.sun.position.set(-18, 34, 26);
    this.lights.sun.target.position.set(0, 6, 0);

    this.buildStage();
    this.buildPump();

    this.balloon = new THREE.InstancedMesh(BOX, lambert(), BALLOON_CAP);
    this.balloon.castShadow = true;
    this.balloon.frustumCulled = false;
    this.balloon.count = 0;
    this.balloonGroup.add(this.balloon);
    this.balloonGroup.position.set(0, KNOT_Y, 0);
    this.scene.add(this.balloonGroup);

    this.string = new THREE.InstancedMesh(BOX, lambert(), STRING_N);
    this.string.frustumCulled = false;
    this.string.castShadow = true;
    for (let i = 0; i < STRING_N; i++) this.string.setColorAt(i, P.ink);
    this.scene.add(this.string);

    this.coinMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.4, 1.4, 0.7, 10), lambert(), MAX_COINS);
    this.coinMesh.castShadow = true;
    this.coinMesh.frustumCulled = false;
    this.coinMesh.count = 0;
    this.scene.add(this.coinMesh);

    this.conf = new THREE.InstancedMesh(BOX, lambert(), CONF_CAP);
    this.conf.castShadow = true;
    this.conf.frustumCulled = false;
    this.conf.count = 0;
    this.scene.add(this.conf);

    this.clouds = new THREE.InstancedMesh(BOX, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x585040 }), this.cloudSeeds.length * 3);
    this.clouds.frustumCulled = false;
    for (let i = 0; i < this.cloudSeeds.length * 3; i++) this.clouds.setColorAt(i, P.cream);
    this.scene.add(this.clouds);

    this.animate = !this.still;
    this.setBalloon(0, 3, true);
  }

  // ---- static scenery ----------------------------------------------------

  private mat(role: Role): THREE.MeshLambertMaterial {
    let m = this.mats.get(role);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: this.pal[role] });
      this.mats.set(role, m);
    }
    return m;
  }

  private box(parent: THREE.Object3D, role: Role, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
    const m = new THREE.Mesh(BOX, this.mat(role));
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private buildStage(): void {
    const P = this.pal;
    const cells: [number, number, number, THREE.Color][] = [];
    for (let x = -11; x <= 11; x++)
      for (let z = -6; z <= 6; z++) {
        const e = (x / 11) ** 2 + (z / 6.2) ** 2;
        if (e > 1) continue;
        cells.push([x, -1, z, (x + z) % 2 === 0 ? P.sage : P.moss]);
        cells.push([x, -2, z, P.umber]);
      }
    const mesh = new THREE.InstancedMesh(BOX, lambert(), cells.length);
    const m = new THREE.Matrix4();
    cells.forEach((c, i) => {
      m.makeTranslation(c[0], c[1] + 0.5, c[2]);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c[3]);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  private buildPump(): void {
    const g = new THREE.Group();
    g.position.set(PUMP_X, 0, PUMP_Z);
    this.scene.add(g);
    this.box(g, 'umber', 6, 1, 6, 0, 0.5, 0);
    this.box(g, 'honey', 3, 6, 3, 0, 4, 0); // barrel
    this.box(g, 'cream', 0.9, 5, 0.5, -0.7, 4, 1.6); // shine strip
    this.box(g, 'clay', 4, 1, 4, 0, 1.5, 0); // collar
    this.box(g, 'clay', 4, 1, 4, 0, 7.5, 0); // cap
    this.box(g, 'cream', 1.6, 1.6, 0.5, 0.2, 4.6, 1.7); // gauge
    this.box(g, 'clay', 0.4, 1, 0.4, 0.2, 4.7, 2.0);
    this.box(g, 'clay', 1.8, 1, 1, 2.6, 8.2, 0); // nozzle
    this.box(g, 'ink', 0.8, 0.8, 0.8, 3.5, 8.4, 0);
    // moving part: rod and T bar
    this.handle.position.set(0, 0, 0);
    g.add(this.handle);
    this.box(this.handle, 'ink', 1, 4.4, 1, 0, 10.2, 0);
    this.box(this.handle, 'umber', 5.6, 1.2, 1.6, 0, 12.8, 0);
    this.box(this.handle, 'cream', 1, 1.2, 1.7, -2.6, 12.8, 0);
    this.box(this.handle, 'cream', 1, 1.2, 1.7, 2.6, 12.8, 0);
  }

  // ---- control from the game --------------------------------------------

  /** Show balloon i with a pump count. `instant` skips the grow animation. */
  setBalloon(i: number, pumps: number, instant = false): void {
    this.tones = tonesFor(i);
    this.pumps = pumps;
    this.rFrom = this.rTo = radiusFor(pumps);
    this.rT0 = -10;
    this.hidden = false;
    this.popT0 = -1;
    this.popped = false;
    this.conf.count = 0;
    this.spawnT0 = instant || this.still ? -10 : clock();
    this.pulseT0 = -10;
    this.shellKey = -1;
    this.applyShell(this.rTo);
    this.dirty = true;
  }

  /** One pump: the balloon grows a step with a quick squash. */
  pump(pumps: number): void {
    const cur = this.currentR();
    this.pumps = pumps;
    this.rFrom = cur;
    this.rTo = radiusFor(pumps);
    this.rT0 = clock();
    this.pulseT0 = this.rT0;
    if (this.still) {
      this.rFrom = this.rTo;
      this.applyShell(this.rTo);
    }
    this.dirty = true;
  }

  /**
   * Pop: a fast radial burst of shards in the balloon's own colors, a short
   * shake, and the string drops. Everything is gone within POP_S seconds.
   */
  pop(): void {
    this.popped = true;
    const sh = this.shell;
    if (!sh || this.still) {
      this.hidden = true;
      this.balloon.count = 0;
      this.dirty = true;
      return;
    }
    const cx = this.balloonGroup.position.x;
    const baseY = this.balloonGroup.position.y;
    const sc = this.balloonGroup.scale;
    // Take every k-th skin voxel so big balloons do not make a huge cloud.
    const stride = Math.max(1, Math.ceil(sh.count / SHARD_MAX));
    let n = 0;
    for (let v = 0; v < sh.count && n < SHARD_MAX; v += stride, n++) {
      const x = sh.xyz[v * 3] * sc.x;
      const y = (sh.xyz[v * 3 + 1] - sh.centerY) * sc.y;
      const z = sh.xyz[v * 3 + 2] * sc.z;
      this.conPos[n * 3] = cx + x;
      this.conPos[n * 3 + 1] = baseY + sh.centerY * sc.y + y;
      this.conPos[n * 3 + 2] = z;
      // Straight out from the middle, with a little scatter. No upward bias.
      const dx = x + (rnd() - 0.5) * 2, dy = y + (rnd() - 0.5) * 2, dz = z + (rnd() - 0.5) * 2;
      const l = Math.hypot(dx, dy, dz) || 1;
      const sp = SHARD_SPEED * (0.6 + rnd() * 0.7);
      this.conVel[n * 3] = (dx / l) * sp;
      this.conVel[n * 3 + 1] = (dy / l) * sp;
      this.conVel[n * 3 + 2] = (dz / l) * sp;
      this.conSize[n] = 0.7 + rnd() * 0.7;
      for (let k = 0; k < 6; k++) this.conRot[n * 6 + k] = rnd() * (k < 3 ? 6 : 14);
      // Balloon colors only: base and shade, with a few bright flecks.
      const tone = sh.tone[v];
      this.conf.setColorAt(n, this.pal[this.tones[tone === 3 ? 3 : rnd() < 0.15 ? 1 : 0]]);
    }
    this.conN = n;
    this.conf.count = n;
    if (this.conf.instanceColor) this.conf.instanceColor.needsUpdate = true;
    this.popT0 = clock();
    this.shakeT0 = this.popT0;
    this.hidden = true;
    this.balloon.count = 0;
    this.dirty = true;
  }

  /** Where the balloon's middle is on screen, in CSS pixels inside the stage. */
  balloonScreen(): { x: number; y: number } {
    const sh = this.shell;
    const p = this.project(new THREE.Vector3(this.balloonGroup.position.x, this.balloonGroup.position.y + (sh ? sh.centerY : 6), 0));
    return { x: p.x, y: p.y };
  }

  /** Banked: the balloon lets go and coins fly to the pile. */
  cashOut(coinsBanked: number): void {
    this.hidden = true;
    this.hideT0 = this.still ? -10 : clock();
    if (this.still) this.balloon.count = 0;
    const sh = this.shell;
    const from = new THREE.Vector3(this.balloonGroup.position.x, this.balloonGroup.position.y + (sh ? sh.centerY : 6), 0);
    for (let i = 0; i < coinsBanked && this.coins.length < MAX_COINS; i++) {
      this.coins.push({ slot: coinSlot(this.coins.length), from: from.clone(), t0: this.still ? -10 : clock() + i * 0.03 });
    }
    this.coinMesh.count = this.coins.length;
    this.dirty = true;
  }

  /** Forget all coins and show a fresh first balloon (used when a run restarts). */
  reset(): void {
    this.coins = [];
    this.coinMesh.count = 0;
    this.setBalloon(0, 0, true);
  }

  // ---- rendering ---------------------------------------------------------

  private currentR(): number {
    if (this.rT0 < 0) return this.rTo;
    const p = (this.now - this.rT0) / 0.16;
    return this.rFrom + (this.rTo - this.rFrom) * easeOut(p);
  }

  private applyShell(r: number): void {
    const key = Math.round(r * 5);
    if (key === this.shellKey) return;
    this.shellKey = key;
    let sh = this.shellCache.get(key);
    if (!sh) {
      sh = balloonShell(key / 5);
      this.shellCache.set(key, sh);
    }
    this.shell = sh;
    const m = new THREE.Matrix4();
    const n = Math.min(sh.count, BALLOON_CAP);
    for (let i = 0; i < n; i++) {
      m.makeTranslation(sh.xyz[i * 3], sh.xyz[i * 3 + 1], sh.xyz[i * 3 + 2]);
      this.balloon.setMatrixAt(i, m);
      this.balloon.setColorAt(i, this.pal[this.tones[sh.tone[i]]]);
    }
    this.balloon.count = this.hidden ? 0 : n;
    this.balloon.instanceMatrix.needsUpdate = true;
    if (this.balloon.instanceColor) this.balloon.instanceColor.needsUpdate = true;
  }

  protected override onResize(aspect: number): void {
    const cam = this.cam as THREE.OrthographicCamera;
    // Keep the balloon, the pump and the pile in view on narrow screens.
    this.viewH = Math.max(46, 28 / aspect);
    cam.left = (-this.viewH * aspect) / 2;
    cam.right = (this.viewH * aspect) / 2;
    cam.top = this.viewH / 2;
    cam.bottom = -this.viewH / 2;
    cam.updateProjectionMatrix();
  }

  override update(t: number): void {
    this.now = t;
    const still = this.still;
    const age = t - this.pulseT0;
    const pulse = age >= 0 && age < 0.22 && !still ? Math.sin((age / 0.22) * Math.PI) : 0;

    // balloon size, squash, spawn, release
    if (!this.hidden) this.applyShell(this.currentR());
    const ten = clamp(this.pumps / 12, 0, 1) ** 2;
    let s = 1;
    if (!still) {
      const sp = (t - this.spawnT0) / 0.28;
      if (sp < 1) s = 0.2 + 0.8 * easeOut(sp);
    }
    if (this.hidden && this.hideT0 > 0) s = 1 - easeOut((t - this.hideT0) / 0.2);
    if (this.hidden && this.hideT0 > 0 && s <= 0.01) this.balloon.count = 0;
    const sx = 1 + 0.1 * pulse;
    const sy = 1 - 0.08 * pulse;
    this.balloonGroup.scale.set(sx * s, sy * s, sx * s);
    this.balloonGroup.rotation.z = still ? 0 : Math.sin(t * 1.5) * 0.03 + Math.sin(t * 37) * 0.025 * ten;
    this.balloonGroup.position.x = still ? 0 : Math.sin(t * 1.1) * 0.25 + Math.sin(t * 29) * 0.18 * ten;
    this.handle.position.y = -2.4 * pulse;

    this.updateString(t, ten);
    this.updateCoins(t);
    this.updateConfetti(t);
    this.updateClouds(t);

    // camera: slow sway, a short shake after a pop
    const az = 0.42 + (still ? 0 : Math.sin(t * 0.25) * 0.05);
    const el = 0.2;
    let sh = 0;
    if (!still) {
      const sa = t - this.shakeT0;
      if (sa >= 0 && sa < 0.2) sh = (1 - sa / 0.2) * 0.9;
    }
    const tx = this.target.x + (sh ? (rnd() - 0.5) * 2 * sh : 0);
    const ty = this.target.y + (sh ? (rnd() - 0.5) * 2 * sh : 0);
    const cam = this.cam as THREE.OrthographicCamera;
    cam.position.set(tx + 60 * Math.cos(el) * Math.sin(az), ty + 60 * Math.sin(el), this.target.z + 60 * Math.cos(el) * Math.cos(az));
    cam.lookAt(tx, ty, this.target.z);
    cam.updateMatrixWorld();
    this.lights.sun.target.updateMatrixWorld();
  }

  private updateString(t: number, ten: number): void {
    const m = new THREE.Matrix4();
    const bx = this.balloonGroup.position.x;
    const sway = this.still ? 0 : 1;
    // After a pop the free end of the string falls and curls onto the pump.
    const drop = this.popped && !this.still && this.popT0 > 0 ? easeOut((t - this.popT0) / 0.3) : this.popped ? 1 : 0;
    for (let i = 0; i < STRING_N; i++) {
      const u = i / (STRING_N - 1);
      const lift = 1 - drop * 0.9; // how much of the string still reaches up
      const x = NOZZLE.x + (bx - NOZZLE.x) * u * (1 - drop * 0.35) + Math.sin(u * Math.PI) * 0.7 * sway * Math.sin(t * 1.7 + 1) * (0.5 + ten) * (1 - drop) + Math.sin(u * Math.PI * 1.5) * drop * 2.2;
      const y = NOZZLE.y + (KNOT_Y - NOZZLE.y) * u * lift + (this.popped ? Math.max(0, Math.sin(u * Math.PI)) * drop * 0.8 : 0);
      const z = PUMP_Z * (1 - u) + Math.sin(u * 3.14) * 0.3 * sway * Math.sin(t * 1.3) * (1 - drop);
      m.makeScale(0.6, 0.6, 0.6).setPosition(x, y, z);
      this.string.setMatrixAt(i, m);
    }
    this.string.instanceMatrix.needsUpdate = true;
    if (this.popped && drop < 1) this.dirty = true;
  }

  private updateCoins(t: number): void {
    const arr = this.coinMesh.instanceMatrix.array as Float32Array;
    let alive = false;
    this.coins.forEach((c, i) => {
      const o = i * 16;
      const p = (t - c.t0) / 0.42;
      let x = c.slot.x, y = c.slot.y, z = c.slot.z, sc = 1;
      if (p < 0) sc = 0;
      else if (p < 1) {
        const e = easeOut(p);
        x = c.from.x + (c.slot.x - c.from.x) * e;
        z = c.from.z + (c.slot.z - c.from.z) * e;
        y = c.from.y + (c.slot.y - c.from.y) * e + Math.sin(e * Math.PI) * 5;
        alive = true;
      }
      arr.fill(0, o, o + 16);
      arr[o] = sc;
      arr[o + 5] = sc;
      arr[o + 10] = sc;
      arr[o + 15] = 1;
      arr[o + 12] = x;
      arr[o + 13] = y;
      arr[o + 14] = z;
      this.coinMesh.setColorAt(i, i % 3 === 2 ? this.pal.cream : this.coinColor);
    });
    if (this.coins.length) {
      this.coinMesh.instanceMatrix.needsUpdate = true;
      if (this.coinMesh.instanceColor) this.coinMesh.instanceColor.needsUpdate = true;
    }
    if (alive) this.dirty = true;
  }

  private updateConfetti(t: number): void {
    if (this.popT0 < 0) return;
    const age = t - this.popT0;
    const g = -26;
    // Drag: shards leave fast and slow down, which reads as a burst.
    const drag = 5;
    const run = (1 - Math.exp(-drag * age)) / drag;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const ps = new THREE.Vector3();
    const sc = new THREE.Vector3();
    // Shards stay full size, then shrink away in the last 35 percent.
    const fade = clamp((POP_S - age) / (POP_S * 0.35), 0, 1);
    for (let i = 0; i < this.conN; i++) {
      const x = this.conPos[i * 3] + this.conVel[i * 3] * run;
      const z = this.conPos[i * 3 + 2] + this.conVel[i * 3 + 2] * run;
      const y = Math.max(0.4, this.conPos[i * 3 + 1] + this.conVel[i * 3 + 1] * run + 0.5 * g * age * age);
      e.set(this.conRot[i * 6] + this.conRot[i * 6 + 3] * age, this.conRot[i * 6 + 1] + this.conRot[i * 6 + 4] * age, this.conRot[i * 6 + 2] + this.conRot[i * 6 + 5] * age);
      q.setFromEuler(e);
      sc.setScalar(fade * this.conSize[i]);
      ps.set(x, y, z);
      m.compose(ps, q, sc);
      this.conf.setMatrixAt(i, m);
    }
    this.conf.instanceMatrix.needsUpdate = true;
    this.dirty = true;
    if (age > POP_S) {
      this.conf.count = 0;
      this.popT0 = -1;
    }
  }

  private updateClouds(t: number): void {
    const arr = this.clouds.instanceMatrix.array as Float32Array;
    let k = 0;
    for (const c of this.cloudSeeds) {
      const span = 56;
      const x = ((c[0] + (this.still ? 0 : t * 0.9) + 28) % span) - 28;
      const fade = clamp((28 - Math.abs(x)) / 6, 0, 1);
      for (let j = 0; j < 3; j++) {
        const o = k * 16;
        arr.fill(0, o, o + 16);
        const s = (2.4 - j * 0.4) * fade;
        arr[o] = s * 1.6;
        arr[o + 5] = s * 0.6;
        arr[o + 10] = s;
        arr[o + 15] = 1;
        arr[o + 12] = x + (j - 1) * 2.6;
        arr[o + 13] = c[1] + (j === 1 ? 0.9 : 0);
        arr[o + 14] = c[2];
        k++;
      }
    }
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  override dispose(): void {
    this.mats.forEach((m) => m.dispose());
    for (const mesh of [this.balloon, this.string, this.coinMesh, this.conf, this.clouds]) {
      mesh.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    super.dispose();
  }
}
