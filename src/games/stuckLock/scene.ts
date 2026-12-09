// The Stuck Lock scene: a chunky voxel padlock with three dial wheels.
// It can wobble and tug, but it has no "success" state at all.
import * as THREE from 'three';
import { PixelStage, addLights, BOX, lambert, reducedMotion } from '../../pixel/PixelStage';
import { makePalette, plainSky, type Palette } from '../../pixel/palette';
import { DIGITS, SPIN_S, STEP, WHEELS, digitAt, spinAngle, spinTarget } from './logic';

type Vox = [number, number, number, THREE.Color];

function voxelMesh(vox: Vox[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(BOX, lambert(), vox.length);
  const m = new THREE.Matrix4();
  vox.forEach(([x, y, z, c], i) => {
    m.makeTranslation(x, y + 0.5, z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

const WHEEL_X = [-4.4, 0, 4.4];
const WHEEL_Y = 6;
const WHEEL_Z = 1.2;
const WHEEL_R = 3;
const WHEEL_W = 3.6;
const TUG_S = 0.5;

const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
interface Wheel {
  group: THREE.Group;
  ang: number;
  from: number;
  to: number;
  start: number;
  dur: number;
  digit: number;
  /** Clock time of the last press (finger down), for the push-in. */
  press: number;
}

export interface WheelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class LockStage extends PixelStage {
  /** Fires when the digit facing the player changes (including mid-spin). */
  onDigit?: (wheel: number, digit: number) => void;
  /** Screen boxes of the wheels in CSS px, for the tap targets. */
  onWheelBoxes?: (boxes: WheelBox[]) => void;
  private clock = 0;
  private wheels: Wheel[] = [];
  private lock = new THREE.Group();
  private shackle = new THREE.Group();
  private wobbleStart = -10;
  private wobbleAmp = 0;
  private tugStart = -10;
  private mats: THREE.Material[] = [];
  private still = reducedMotion();
  private target = new THREE.Vector3(0, 10.5, 0);

  constructor(canvas: HTMLCanvasElement) {
    super(canvas, { px: 3 });
    const P: Palette = makePalette(0.92);
    this.setPalette(P, plainSky(P));
    const { sun } = addLights(this.scene, 20);
    sun.position.set(-18, 36, 28);
    sun.target.position.set(0, 6, 0);

    // Ground slab.
    const g: Vox[] = [];
    for (let x = -10; x <= 10; x++) {
      for (let z = -6; z <= 6; z++) {
        g.push([x, -1, z, (x + z) % 2 === 0 ? P.sage : P.moss]);
        if (Math.abs(x) >= 9 || Math.abs(z) >= 5) g.push([x, -2, z, P.umber]);
      }
    }
    const ground = voxelMesh(g);
    ground.castShadow = false;
    this.scene.add(ground);

    // Body, with rounded corners and a window for the wheels.
    const b: Vox[] = [];
    for (let x = -7; x <= 7; x++) {
      for (let y = 0; y <= 11; y++) {
        for (let z = -3; z <= 3; z++) {
          const edgeX = Math.abs(x) === 7;
          const edgeY = y === 0 || y === 11;
          const edgeZ = Math.abs(z) === 3;
          if ((edgeX && edgeY) || (edgeX && edgeZ) || (edgeY && edgeZ)) continue; // round the corners
          const window = y >= 3 && y <= 8 && Math.abs(x) <= 6 && z >= 1;
          if (window) continue;
          let c = P.clay;
          if (z >= 2 && (y === 2 || y === 9) && Math.abs(x) <= 6) c = P.umber; // bezel lines
          else if (y === 10 && z === 3) c = P.honey;
          b.push([x, y, z, c]);
        }
      }
    }
    // Back wall of the window so you never see through the lock.
    for (let x = -6; x <= 6; x++) for (let y = 3; y <= 8; y++) b.push([x, y, 0, P.umber]);
    this.lock.add(voxelMesh(b));

    // Shackle: an arch of brass voxels that sits in the top of the body.
    const s: Vox[] = [];
    for (let x = -6; x <= 6; x++) {
      for (let y = 12; y <= 22; y++) {
        const r = Math.hypot(x, y - 15);
        const arch = y >= 15 && r >= 3.4 && r <= 5.6;
        const leg = y < 15 && (Math.abs(x) === 4 || Math.abs(x) === 5);
        if (!arch && !leg) continue;
        for (let z = -1; z <= 1; z++) s.push([x, y, z, P.honey]);
      }
    }
    this.shackle.add(voxelMesh(s));
    this.lock.add(this.shackle);

    // Wheels: ten facet slabs around an axis along x.
    const creamMat = lambert();
    creamMat.color.copy(P.cream);
    const honeyMat = lambert();
    honeyMat.color.copy(P.honey);
    const markMat = lambert();
    markMat.color.copy(P.clay);
    this.mats.push(creamMat, honeyMat, markMat);
    const facetH = 2 * WHEEL_R * Math.tan(Math.PI / DIGITS) + 0.15;
    for (let i = 0; i < WHEELS; i++) {
      const group = new THREE.Group();
      group.position.set(WHEEL_X[i], WHEEL_Y, WHEEL_Z);
      for (let k = 0; k < DIGITS; k++) {
        const th = k * STEP;
        const slab = new THREE.Mesh(BOX, k % 2 ? honeyMat : creamMat);
        slab.scale.set(WHEEL_W, facetH, 0.9);
        slab.position.set(0, (WHEEL_R - 0.45) * Math.sin(th), (WHEEL_R - 0.45) * Math.cos(th));
        slab.rotation.x = -th;
        slab.castShadow = true;
        slab.receiveShadow = true;
        group.add(slab);
      }
      // A clay core so the wheel reads as solid from the side.
      const core = new THREE.Mesh(BOX, markMat);
      core.scale.set(WHEEL_W - 0.4, WHEEL_R * 1.5, WHEEL_R * 1.5);
      group.add(core);
      this.lock.add(group);
      this.wheels.push({ group, ang: 0, from: 0, to: 0, start: 0, dur: 0, digit: 0, press: -10 });
    }
    this.scene.add(this.lock);
  }

  /** Finger down on a wheel: it pushes in a hair, at once. */
  press(i: number): void {
    this.wheels[i].press = this.clock;
    this.dirty = true;
  }

  /** Spin a wheel so it ends on `digit`. */
  spin(i: number, digit: number): void {
    const w = this.wheels[i];
    w.press = this.clock;
    if (this.still) {
      w.ang = w.from = w.to = spinTarget(w.ang, digit, 0);
      w.dur = 0;
      this.applyWheel(i);
    } else {
      w.from = w.ang;
      w.to = spinTarget(w.ang, digit, 1);
      w.start = this.clock;
      w.dur = SPIN_S;
    }
    this.wobble(0.045);
    this.dirty = true;
  }

  /** Shake the whole lock a little. */
  wobble(amp: number): void {
    if (this.still) return;
    this.wobbleStart = this.clock;
    this.wobbleAmp = amp;
    this.dirty = true;
  }

  /** Pull on the shackle: it lifts a hair and drops back. The lock stays shut. */
  tug(): void {
    this.wobble(0.085);
    if (this.still) return;
    this.tugStart = this.clock;
  }

  private applyWheel(i: number): void {
    const w = this.wheels[i];
    w.group.rotation.x = w.ang;
    const d = digitAt(w.ang);
    if (d !== w.digit) {
      w.digit = d;
      this.onDigit?.(i, d);
    }
  }

  override update(_t: number, dt: number): void {
    this.clock += dt;
    let busy = false;
    this.wheels.forEach((w, i) => {
      if (w.dur > 0) {
        const p = Math.min(1, (this.clock - w.start) / w.dur);
        w.ang = spinAngle(w.from, w.to, p);
        if (p >= 1) w.dur = 0;
        else busy = true;
        this.applyWheel(i);
      }
    });

    // Push-in: the wheel dips back 0.4 units for a moment and returns.
    for (const w of this.wheels) {
      const pa = this.clock - w.press;
      const push = !this.still && pa >= 0 && pa < 0.16 ? Math.sin((pa / 0.16) * Math.PI) : 0;
      w.group.position.z = WHEEL_Z - 0.4 * push;
      if (pa >= 0 && pa < 0.16) busy = true;
    }

    const wa = this.clock - this.wobbleStart;
    if (wa < 1.2) {
      const decay = Math.exp(-wa * 6);
      this.lock.rotation.z = Math.sin(wa * 34) * this.wobbleAmp * decay;
      this.lock.rotation.x = Math.sin(wa * 27 + 1) * this.wobbleAmp * 0.35 * decay;
      this.lock.position.x = Math.sin(wa * 52) * this.wobbleAmp * 6 * decay;
      busy = true;
    } else {
      this.lock.rotation.set(0, 0, 0);
      this.lock.position.x = 0;
    }

    // Tug: the shackle strains up against the lock (quick, then slower as it
    // runs out of play), holds a beat, then clunks back and bounces once.
    const ta = this.clock - this.tugStart;
    if (ta < TUG_S) {
      let lift: number;
      if (ta < 0.1) lift = easeOut(ta / 0.1);
      else if (ta < 0.22) lift = 1 + 0.06 * Math.sin((ta - 0.1) * 90); // strained rattle
      else if (ta < 0.3) lift = 1 - easeOut((ta - 0.22) / 0.08); // drops
      else lift = 0.22 * Math.sin(((ta - 0.3) / (TUG_S - 0.3)) * Math.PI); // one small bounce
      this.shackle.position.y = Math.max(0, lift) * 1.1;
      // The clunk: the whole body jolts down as the shackle lands.
      this.lock.position.y = ta >= 0.28 && ta < 0.38 ? -0.35 * Math.sin(((ta - 0.28) / 0.1) * Math.PI) : 0;
      busy = true;
    } else {
      this.shackle.position.y = 0;
      this.lock.position.y = 0;
    }
    if (busy) this.dirty = true;
  }

  protected override onResize(asp: number): void {
    const W = 25;
    const H = W / asp;
    Object.assign(this.cam, { left: -W / 2, right: W / 2, top: H / 2, bottom: -H / 2 });
    const az = 0.32;
    const el = 0.3;
    this.cam.position.set(this.target.x + 60 * Math.cos(el) * Math.sin(az), this.target.y + 60 * Math.sin(el), this.target.z + 60 * Math.cos(el) * Math.cos(az));
    this.cam.lookAt(this.target);
    (this.cam as THREE.OrthographicCamera).updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    const boxes: WheelBox[] = WHEEL_X.map((x) => {
      const c = this.project(new THREE.Vector3(x, WHEEL_Y, WHEEL_Z + WHEEL_R));
      const r = this.project(new THREE.Vector3(x + WHEEL_W / 2, WHEEL_Y, WHEEL_Z + WHEEL_R));
      const t = this.project(new THREE.Vector3(x, WHEEL_Y + 2.4, WHEEL_Z + WHEEL_R));
      return { x: c.x, y: c.y, w: Math.abs(r.x - c.x) * 2, h: Math.abs(c.y - t.y) * 2 };
    });
    this.onWheelBoxes?.(boxes);
  }

  override dispose(): void {
    this.mats.forEach((m) => m.dispose());
    super.dispose();
  }
}
