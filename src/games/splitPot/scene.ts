// The Split the Pot scene: a voxel table, you on the left, Pip on the right,
// and 10 coins that slide between the two sides.
import * as THREE from 'three';
import { PixelStage, addLights, BOX, lambert, reducedMotion } from '../../pixel/PixelStage';
import { makePalette, plainSky, type Palette } from '../../pixel/palette';
import { SIDE_X, coinLayout, type CoinSpot, type PotLayout } from './logic';

type Vox = [number, number, number, THREE.Color];
export type PipMood = 'idle' | 'yes' | 'no';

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

/** A chunky figure. Local +z is its face. Feet sit at y = 0. */
function figure(P: Palette, kind: 'pip' | 'you'): THREE.Group {
  const body = kind === 'pip' ? P.sea : P.clay;
  const head = kind === 'pip' ? P.cream : P.honey;
  const v: Vox[] = [];
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: THREE.Color) => {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) v.push([x, y, z, c]);
  };
  box(-1, -1, 0, 0, 0, 0, P.umber); // legs
  box(1, 1, 0, 0, 0, 0, P.umber);
  box(-1, 1, 1, 3, -1, 1, body); // torso
  box(-2, -2, 1, 3, 0, 0, body); // arms
  box(2, 2, 1, 3, 0, 0, body);
  box(-1, 1, 4, 6, -1, 1, head); // head
  v.push([-1, 5, 1, P.ink], [1, 5, 1, P.ink]); // eyes (replace head voxels)
  if (kind === 'pip') {
    box(-1, 1, 2, 2, 1, 1, P.cream); // chest plate
    v.push([0, 4, 1, P.clay]); // mouth
    v.push([0, 7, 0, P.umber], [0, 8, 0, P.clay]); // antenna
  } else {
    box(-1, 1, 7, 7, -1, 1, P.umber); // hair
    box(-1, 1, 5, 6, -1, -1, P.umber);
    v.push([0, 4, 1, P.umber]);
  }
  // Remove duplicates at the same cell (later entries win).
  const seen = new Map<string, Vox>();
  for (const e of v) seen.set(`${e[0]},${e[1]},${e[2]}`, e);
  const g = new THREE.Group();
  g.add(voxelMesh([...seen.values()]));
  g.scale.setScalar(0.82);
  return g;
}

const FIG_X = 7.6;
const FIG_Z = -3.4;
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);

interface Coin {
  cur: CoinSpot;
  from: CoinSpot;
  to: CoinSpot;
  start: number;
  dur: number;
}

export interface LabelPoints {
  you: { x: number; y: number };
  pip: { x: number; y: number };
  w: number;
  h: number;
}

export class SplitPotStage extends PixelStage {
  /** Called after each resize with screen points for the HTML name tags. */
  onLabels?: (p: LabelPoints) => void;
  private clock = 0;
  private coins: Coin[] = [];
  private coinMesh: THREE.InstancedMesh;
  private pip: THREE.Group;
  private you: THREE.Group;
  private mood: PipMood = 'idle';
  private moodStart = -10;
  private mats: THREE.Material[] = [];
  private still = reducedMotion();
  private target = new THREE.Vector3(0, 0.8, 0);

  constructor(canvas: HTMLCanvasElement) {
    super(canvas, { px: 3 });
    const P = makePalette(0.92);
    this.setPalette(P, plainSky(P));
    const { sun } = addLights(this.scene, 24);
    sun.position.set(-22, 38, 26);
    sun.target.position.set(0, 0, 0);

    // Table: a checkered top, an umber apron, and a colored pad under each side.
    const t: Vox[] = [];
    for (let x = -10; x <= 10; x++) {
      for (let z = -5; z <= 5; z++) {
        const onYou = Math.abs(x + SIDE_X) <= 3.2 && Math.abs(z) <= 3;
        const onPip = Math.abs(x - SIDE_X) <= 3.2 && Math.abs(z) <= 3;
        const checker = (x + z) % 2 === 0 ? P.sage : P.moss;
        t.push([x, -1, z, onYou ? P.clay : onPip ? P.sea : checker]);
        if (Math.abs(x) >= 9 || Math.abs(z) >= 4) t.push([x, -2, z, P.umber]);
      }
    }
    const table = voxelMesh(t);
    table.castShadow = false;
    this.scene.add(table);
    this.mats.push(table.material as THREE.Material);

    this.you = figure(P, 'you');
    this.you.position.set(-FIG_X, 0, FIG_Z);
    this.you.rotation.y = Math.PI / 2 - 0.55;
    this.pip = figure(P, 'pip');
    this.pip.position.set(FIG_X, 0, FIG_Z);
    this.pip.rotation.y = -Math.PI / 2 + 0.55;
    this.scene.add(this.you, this.pip);
    this.mats.push(...[this.you, this.pip].map((g) => (g.children[0] as THREE.Mesh).material as THREE.Material));

    this.coinMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.05, 1.05, 0.6, 10), lambert(), 10);
    this.coinMesh.castShadow = true;
    this.coinMesh.receiveShadow = true;
    this.coinMesh.frustumCulled = false;
    this.mats.push(this.coinMesh.material as THREE.Material);
    for (let i = 0; i < 10; i++) this.coinMesh.setColorAt(i, i % 2 ? P.cream : P.honey);
    this.scene.add(this.coinMesh);
    const pile = coinLayout({ kind: 'pile' });
    this.coins = pile.map((s) => ({ cur: { ...s }, from: s, to: s, start: 0, dur: 0 }));
    this.writeCoins();
    this.setEdgeThreshold(1.5 / 139);
  }

  setLayout(layout: PotLayout): void {
    const to = coinLayout(layout);
    this.coins.forEach((c, i) => {
      c.from = { ...c.cur };
      c.to = to[i];
      c.start = this.clock + (this.still ? 0 : i * 0.03);
      c.dur = this.still ? 0 : 0.55;
    });
    this.dirty = true;
    if (this.still) this.update(this.clock, 0);
  }

  setMood(m: PipMood): void {
    this.mood = m;
    this.moodStart = this.clock;
    this.dirty = true;
  }

  private writeCoins(): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.coins.forEach((c, i) => {
      const s = Math.max(0.001, c.cur.s);
      m.compose(new THREE.Vector3(c.cur.x, c.cur.y, c.cur.z), q, new THREE.Vector3(s, s, s));
      this.coinMesh.setMatrixAt(i, m);
    });
    this.coinMesh.instanceMatrix.needsUpdate = true;
  }

  override update(_t: number, dt: number): void {
    this.clock += dt;
    let moving = false;
    for (const c of this.coins) {
      const p = c.dur === 0 ? 1 : Math.min(1, Math.max(0, (this.clock - c.start) / c.dur));
      if (p < 1) moving = true;
      const e = easeOut(p);
      const hop = c.from.s > 0 && c.to.s > 0 && (c.from.x !== c.to.x || c.from.z !== c.to.z) ? Math.sin(p * Math.PI) * 3.2 : 0;
      c.cur = {
        x: c.from.x + (c.to.x - c.from.x) * e,
        y: c.from.y + (c.to.y - c.from.y) * e + hop,
        z: c.from.z + (c.to.z - c.from.z) * e,
        s: c.from.s + (c.to.s - c.from.s) * e,
      };
    }
    this.writeCoins();

    // Pip: a hop for yes, a head shake for no, a slow breath otherwise.
    const age = this.clock - this.moodStart;
    const base = -Math.PI / 2 + 0.55;
    let y = 0;
    let rot = base;
    if (!this.still) {
      if (this.mood === 'yes' && age < 0.9) y = Math.abs(Math.sin((age / 0.45) * Math.PI)) * 1.8;
      else if (this.mood === 'no' && age < 0.9) rot = base + Math.sin(age * 22) * 0.4 * (1 - age / 0.9);
      else this.pip.scale.y = 0.82 * (1 + Math.sin(this.clock * 2.2) * 0.012);
      if (age < 0.9) this.pip.scale.y = 0.82;
    }
    this.pip.position.y = y;
    this.pip.rotation.y = rot;
    if (!this.still || moving) this.dirty = true;
  }

  protected override onResize(asp: number): void {
    const W = 22;
    const H = W / asp;
    Object.assign(this.cam, { left: -W / 2, right: W / 2, top: H / 2, bottom: -H / 2 });
    const az = -0.5;
    const el = 0.72;
    this.cam.position.set(this.target.x + 60 * Math.cos(el) * Math.sin(az), this.target.y + 60 * Math.sin(el), this.target.z + 60 * Math.cos(el) * Math.cos(az));
    this.cam.lookAt(this.target);
    (this.cam as THREE.OrthographicCamera).updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    this.onLabels?.({
      you: this.project(new THREE.Vector3(-FIG_X, 7.9, FIG_Z)),
      pip: this.project(new THREE.Vector3(FIG_X, 7.9, FIG_Z)),
      w: this.cssW,
      h: this.cssH,
    });
  }

  override dispose(): void {
    this.mats.forEach((m) => m.dispose());
    this.coinMesh.geometry.dispose();
    super.dispose();
  }
}
