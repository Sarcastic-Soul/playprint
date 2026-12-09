// The Bomb Squad scene: one item on a little round plate, big and centred.
// The game drives it from its own requestAnimationFrame loop: show() swaps the
// item and the caller draws right away with frame(), so a new item is on the
// very next paint. animate stays false so the shared 30 fps loop never draws
// a stale frame between ours.
import * as THREE from 'three';
import { PixelStage, BOX, lambert, addLights, reducedMotion } from '../../pixel/PixelStage';
import { makePalette, mixColor, type Palette, type Role, type Sky } from '../../pixel/palette';
import { modelFor, type ModelName } from './models';
import type { ItemSpec } from './logic';

const ITEM_CAP = 900;
const PUFF_N = 14;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeOut = (p: number) => 1 - (1 - clamp(p, 0, 1)) ** 3;

export const SQUISH_S = 0.24;
export const COIN_S = 0.34;
export const PUFF_S = 0.4;

function bombSky(pal: Palette): Sky {
  return {
    top: mixColor(pal.cream, pal.sea, 0.42),
    mid: mixColor(pal.cream, pal.sea, 0.2),
    bot: mixColor(pal.cream, pal.honey, 0.28),
    sunCol: pal.cream.clone(),
    sun: [0.82, 0.86, 0.04],
  };
}

export class BombStage extends PixelStage {
  readonly pal = makePalette(0.85);
  private readonly still = reducedMotion();
  private readonly lights: ReturnType<typeof addLights>;
  private readonly item: THREE.InstancedMesh;
  private readonly itemGroup = new THREE.Group();
  private readonly sparkParts: THREE.Mesh[] = [];
  private readonly coinSpin = new THREE.Group();
  private readonly coin: THREE.Mesh;
  private readonly puff: THREE.InstancedMesh;
  private readonly puffSeed: Float32Array = new Float32Array(PUFF_N * 5);
  private readonly gold = this.pal.honey.clone().multiplyScalar(0.8);
  private viewH = 40;
  private spark: readonly [number, number, number] | null = null;
  private height = 12;
  private itemT0 = -10;
  private fbT0 = -10;
  private fbKind: 'coin' | 'puff' | null = null;
  private shownName: ModelName | null = null;
  private readonly plate: THREE.InstancedMesh;
  /** Plate top cells on the rim: instance index and angle. */
  private readonly rim: { i: number; a: number; c: THREE.Color }[] = [];
  private rimBomb = false;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas, { px: 3 });
    const P = this.pal;
    this.setPalette(P, bombSky(P));
    this.animate = false;
    this.lights = addLights(this.scene, 18);
    this.lights.sun.position.set(-14, 30, 24);
    this.lights.sun.target.position.set(0, 4, 0);

    // plate
    const cells: [number, number, THREE.Color][] = [];
    for (let x = -10; x <= 10; x++)
      for (let z = -10; z <= 10; z++) {
        const d = Math.hypot(x, z);
        if (d > 9.4) continue;
        cells.push([x, z, d > 7.6 ? (((x + z) & 1) === 0 ? P.honey : P.cream) : ((x + z) & 1) === 0 ? P.sage : P.moss]);
      }
    const plate = new THREE.InstancedMesh(BOX, lambert(), cells.length * 2);
    const m = new THREE.Matrix4();
    let n = 0;
    for (const [x, z, c] of cells) {
      m.makeTranslation(x, -0.5, z);
      plate.setMatrixAt(n, m);
      if (Math.hypot(x, z) > 7.6) this.rim.push({ i: n, a: Math.atan2(z, x), c });
      plate.setColorAt(n++, c);
      m.makeTranslation(x, -1.5, z);
      plate.setMatrixAt(n, m);
      plate.setColorAt(n++, P.umber);
    }
    plate.castShadow = true;
    plate.receiveShadow = true;
    plate.frustumCulled = false;
    this.scene.add(plate);
    this.plate = plate;

    // the item
    this.item = new THREE.InstancedMesh(BOX, lambert(), ITEM_CAP);
    this.item.castShadow = true;
    this.item.frustumCulled = false;
    this.item.count = 0;
    this.itemGroup.add(this.item);
    this.scene.add(this.itemGroup);

    // fuse spark (unlit so the palette picks its bright colors)
    const sparkRoles: Role[] = ['honey', 'cream', 'clay', 'clay', 'cream'];
    for (const role of sparkRoles) {
      const s = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: P[role] }));
      s.visible = false;
      this.itemGroup.add(s);
      this.sparkParts.push(s);
    }

    // small coin that rises off a tapped fruit
    this.coin = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.6, 12), new THREE.MeshLambertMaterial({ color: mixColor(P.honey, P.clay, 0.3) }));
    this.coin.rotation.x = Math.PI / 2;
    this.coinSpin.add(this.coin);
    this.coinSpin.visible = false;
    this.scene.add(this.coinSpin);

    // smoke puff for a tapped bomb
    this.puff = new THREE.InstancedMesh(BOX, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x403830 }), PUFF_N);
    this.puff.frustumCulled = false;
    this.puff.count = 0;
    for (let i = 0; i < PUFF_N; i++) this.puff.setColorAt(i, i % 3 === 0 ? P.umber : P.cream);
    this.scene.add(this.puff);
  }

  /** Put an item on the plate (or clear it with null). `t` is in seconds, performance.now() / 1000. */
  show(spec: ItemSpec | null, t: number): void {
    this.fbKind = null;
    this.coinSpin.visible = false;
    this.puff.count = 0;
    this.itemT0 = t;
    if (!spec) {
      this.item.count = 0;
      this.shownName = null;
      this.setHazard(false);
      this.spark = null;
      this.sparkParts.forEach((s) => (s.visible = false));
      return;
    }
    this.setHazard(spec.kind === 'bomb');
    const name: ModelName = spec.kind === 'bomb' ? 'bomb' : (spec.fruit as ModelName);
    const model = modelFor(name);
    const m = new THREE.Matrix4();
    const n = Math.min(model.vox.length, ITEM_CAP);
    for (let i = 0; i < n; i++) {
      const v = model.vox[i];
      m.makeTranslation(v[0], v[1] + 0.5, v[2]);
      this.item.setMatrixAt(i, m);
      this.item.setColorAt(i, v[3] === 'gold' ? this.gold : this.pal[v[3]]);
    }
    this.item.count = n;
    this.item.instanceMatrix.needsUpdate = true;
    if (this.item.instanceColor) this.item.instanceColor.needsUpdate = true;
    this.spark = model.spark;
    this.height = model.height;
    this.shownName = name;
    this.dirty = true;
  }

  /** A bomb sits on a rim of black and orange warning stripes. Fruit sit on the calm rim. */
  private setHazard(on: boolean): void {
    if (on === this.rimBomb) return;
    this.rimBomb = on;
    const P = this.pal;
    for (const r of this.rim) {
      const stripe = Math.floor(((r.a + Math.PI) / (Math.PI * 2)) * 16) % 2 === 0;
      this.plate.setColorAt(r.i, on ? (stripe ? P.ink : P.clay) : r.c);
    }
    if (this.plate.instanceColor) this.plate.instanceColor.needsUpdate = true;
    this.dirty = true;
  }

  /** A tap landed on the item: coin for fruit, smoke for a bomb. */
  feedback(kind: 'coin' | 'puff', t: number): void {
    this.fbKind = kind;
    this.fbT0 = t;
    if (kind === 'puff') {
      const top = this.height;
      for (let i = 0; i < PUFF_N; i++) {
        const a = Math.random() * Math.PI * 2;
        const o = i * 5;
        this.puffSeed[o] = Math.cos(a) * (0.5 + Math.random() * 2.5); // start x
        this.puffSeed[o + 1] = top * 0.5 + Math.random() * top * 0.4; // start y
        this.puffSeed[o + 2] = Math.sin(a) * (0.5 + Math.random() * 2.5); // start z
        this.puffSeed[o + 3] = (Math.random() - 0.5) * 10; // drift x
        this.puffSeed[o + 4] = 5 + Math.random() * 8; // rise
      }
      this.puff.count = PUFF_N;
    }
    this.dirty = true;
  }

  protected override onResize(aspect: number): void {
    const cam = this.cam as THREE.OrthographicCamera;
    this.viewH = Math.max(34, 24 / aspect);
    cam.left = (-this.viewH * aspect) / 2;
    cam.right = (this.viewH * aspect) / 2;
    cam.top = this.viewH / 2;
    cam.bottom = -this.viewH / 2;
    cam.updateProjectionMatrix();
  }

  override update(t: number): void {
    const still = this.still;
    const age = t - this.itemT0;
    // Item: a tiny pop-in, a gentle bob, a squish after a fruit tap.
    let sx = 1, sy = 1;
    if (!still && age < 0.08) sx = sy = 0.9 + 0.1 * (age / 0.08);
    if (this.fbKind) {
      const p = (t - this.fbT0) / SQUISH_S;
      if (p >= 0 && p < 1) {
        const k = Math.sin(p * Math.PI) * (1 - p * 0.4);
        if (this.fbKind === 'coin') {
          sx *= 1 + 0.22 * k;
          sy *= 1 - 0.3 * k;
        } else {
          sx *= 1 + 0.08 * k;
          sy *= 1 + 0.04 * k;
        }
      }
    }
    const bob = still ? 0 : Math.sin(t * 3.2) * 0.25;
    this.itemGroup.scale.set(sx, sy, sx);
    this.itemGroup.position.y = Math.max(0, bob);
    this.itemGroup.rotation.y = still ? 0 : Math.sin(t * 1.6) * 0.14;

    // Fuse spark flickers.
    this.sparkParts.forEach((s, i) => {
      const on = !!this.spark && this.shownName === 'bomb';
      s.visible = on && (i < 2 || Math.sin(t * 40 + i * 7) > -0.2);
      if (!on || !this.spark) return;
      const f = still ? 0 : Math.sin(t * 31 + i * 5);
      const dir = [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1]][i];
      const reach = i === 0 ? 0 : 1.4 + 0.5 * f;
      const sz = i === 0 ? 1.7 + 0.25 * f : 0.9;
      s.scale.setScalar(sz);
      s.position.set(this.spark[0] + dir[0] * reach, this.spark[1] + 0.5 + dir[1] * reach, this.spark[2]);
    });

    // Feedback particles.
    const fp = (t - this.fbT0) / (this.fbKind === 'puff' ? PUFF_S : COIN_S);
    this.coinSpin.visible = this.fbKind === 'coin' && fp >= 0 && fp < 1;
    if (this.coinSpin.visible) {
      const e = easeOut(fp);
      this.coinSpin.position.set(0, this.height + 2 + e * 5, 2);
      this.coinSpin.rotation.y = fp * Math.PI * (still ? 0 : 3);
      this.coinSpin.scale.setScalar(fp > 0.75 ? 1 - (fp - 0.75) * 4 : 1);
    }
    if (this.fbKind === 'puff') {
      if (fp >= 1) {
        this.puff.count = 0;
      } else {
        const arr = this.puff.instanceMatrix.array as Float32Array;
        for (let i = 0; i < PUFF_N; i++) {
          const o = i * 5;
          const e = easeOut(fp);
          const grow = fp < 0.3 ? 0.6 + (fp / 0.3) * 1.1 : 1.7 * (1 - (fp - 0.3) / 0.7);
          const j = i * 16;
          arr.fill(0, j, j + 16);
          arr[j] = arr[j + 5] = arr[j + 10] = Math.max(0, grow);
          arr[j + 15] = 1;
          arr[j + 12] = this.puffSeed[o] + this.puffSeed[o + 3] * e;
          arr[j + 13] = this.puffSeed[o + 1] + this.puffSeed[o + 4] * e;
          arr[j + 14] = this.puffSeed[o + 2] + this.puffSeed[o + 3] * 0.3 * e;
        }
        this.puff.instanceMatrix.needsUpdate = true;
      }
    }

    // Camera: item sits a little above the middle of the screen.
    const az = 0.5;
    const el = 0.3;
    const ty = 6 - this.viewH * 0.05;
    const cam = this.cam as THREE.OrthographicCamera;
    cam.position.set(60 * Math.cos(el) * Math.sin(az), ty + 60 * Math.sin(el), 60 * Math.cos(el) * Math.cos(az));
    cam.lookAt(0, ty, 0);
    cam.updateMatrixWorld();
    this.lights.sun.target.updateMatrixWorld();
  }

  override dispose(): void {
    this.item.dispose();
    this.puff.dispose();
    this.plate.dispose();
    (this.plate.material as THREE.Material).dispose();
    (this.item.material as THREE.Material).dispose();
    (this.puff.material as THREE.Material).dispose();
    this.sparkParts.forEach((s) => (s.material as THREE.Material).dispose());
    (this.coin.material as THREE.Material).dispose();
    this.coin.geometry.dispose();
    super.dispose();
  }
}
