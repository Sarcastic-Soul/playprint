// Dev preview for the home builder models: /?dev=models
// Flags: &view=houses|props|furniture|character  &page=0  &kit=cottage
//        &wall=cream &roof=clay &trim=umber  &az=0.62  &el=0.55  &px=3
//        &noroof=1  &furnish=1 (houses only: a few pieces of furniture inside)
//        &ground=sage|honey|cream|sea
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Role } from '../pixel/palette';
import { BOX, PixelStage, addLights, lambert } from '../pixel/PixelStage';
import { ROLES, makePalette, plainSky, type Palette } from '../pixel/palette';
import { FINE, PICKABLE, type HouseKitId, type ItemModel, type ModelVoxel } from '../home/types';
import { CHARACTER, FURNITURE, HOUSE_KITS, PROPS, buildHouse, itemById } from '../home/models';

// ------------------------------------------------------------------ scene data

interface PV {
  /** World units, the voxel's min corner. */
  x: number;
  y: number;
  z: number;
  role: Role;
}
interface Label {
  text: string;
  x: number;
  y: number;
  z: number;
}
interface Scene {
  voxels: PV[];
  /** Ground cells (x, z in cells). */
  cells: { x: number; z: number }[];
  labels: Label[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

function newScene(): Scene {
  return { voxels: [], cells: [], labels: [], minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9, maxY: 0 };
}

/** Quarter turns around the middle of the model's cell block. */
function turn(x: number, z: number, bw: number, bd: number, r: number): [number, number] {
  let px = x;
  let pz = z;
  let w = bw;
  let d = bd;
  for (let i = 0; i < r; i++) {
    const nx = d - 1 - pz;
    const nz = px;
    px = nx;
    pz = nz;
    [w, d] = [d, w];
  }
  return [px, pz];
}

function putVoxels(s: Scene, vs: ModelVoxel[], cw: number, cd: number, ox: number, oy: number, oz: number, rot: number, accent: Role): void {
  for (const v of vs) {
    const [x, z] = turn(v.x, v.z, cw * 2, cd * 2, rot);
    const role: Role = v.role === 'accent' ? accent : v.role === 'wall' ? 'cream' : v.role === 'roof' ? 'clay' : v.role === 'trim' ? 'umber' : v.role;
    s.voxels.push({ x: ox + x * FINE, y: oy + v.y * FINE, z: oz + z * FINE, role });
  }
}

function grow(s: Scene, x0: number, z0: number, x1: number, z1: number, y1: number): void {
  s.minX = Math.min(s.minX, x0);
  s.maxX = Math.max(s.maxX, x1);
  s.minZ = Math.min(s.minZ, z0);
  s.maxZ = Math.max(s.maxZ, z1);
  s.maxY = Math.max(s.maxY, y1);
}

function addGround(s: Scene, pad: number): void {
  const x0 = Math.floor(s.minX) - pad;
  const x1 = Math.ceil(s.maxX) + pad;
  const z0 = Math.floor(s.minZ) - pad;
  const z1 = Math.ceil(s.maxZ) + pad;
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) s.cells.push({ x, z });
  s.minX = x0;
  s.maxX = x1;
  s.minZ = z0;
  s.maxZ = z1;
}

interface Opts {
  kit: HouseKitId;
  wall: Role;
  roof: Role;
  trim: Role;
  roofOn: boolean;
  furnish: boolean;
}

function houseScene(o: Opts): Scene {
  const s = newScene();
  const kits = HOUSE_KITS.map((k) => k.id);
  const list = o.kit === ('all' as string) ? kits : [o.kit];
  list.forEach((kit, i) => {
    const h = buildHouse({ kit, wall: o.wall, roof: o.roof, trim: o.trim });
    const ox = (i % 3) * 10;
    const oz = Math.floor(i / 3) * 12;
    for (const v of h.body) s.voxels.push({ x: ox + v.x * FINE, y: v.y * FINE, z: oz + v.z * FINE, role: v.role });
    if (o.roofOn) for (const v of h.roof) s.voxels.push({ x: ox + v.x * FINE, y: v.y * FINE, z: oz + v.z * FINE, role: v.role });
    grow(s, ox, oz, ox + h.cw, oz + h.cd, 12);
    // a visitor at the door for scale
    putVoxels(s, CHARACTER.parts.flatMap((p) => p.voxels), 1, 1, ox + h.door.outside.x + 0.25, 0, oz + h.door.outside.z + 0.2, 0, 'clay');
    s.labels.push({ text: `${kit} ${h.cw}x${h.cd}, ${h.body.length}+${h.roof.length}`, x: ox + h.cw / 2, y: 0, z: oz + h.cd + 1.3 });
    if (o.furnish) {
      const fy = h.floorY * FINE;
      const put = (id: string, cx: number, cz: number, rot: number, accent?: Role) => {
        const it = itemById(id);
        if (!it) return;
        putVoxels(s, it.voxels, it.cw, it.cd, ox + cx, fy, oz + cz, rot, accent ?? it.accent ?? 'clay');
      };
      const ix = h.interior.x;
      const iz = h.interior.z;
      put('bed', ix, iz, 0);
      put('bookshelf', ix + 3, iz, 0);
      put('fireplace', ix + 1, iz + h.interior.d - 1, 2);
      put('sofa', ix + 1, iz + 2, 0);
      put('dining-table', ix + 2, iz + 2, 0);
      put('rug', ix + 3, iz + 3, 0);
      put('potted-plant', ix + 4, iz + 4, 0);
    }
  });
  addGround(s, 2);
  return s;
}

const PAGE = 8;

function itemScene(items: ItemModel[], page: number): Scene {
  const s = newScene();
  const slice = items.slice(page * PAGE, page * PAGE + PAGE);
  const perRow = 4;
  const pitch = 6;
  slice.forEach((it, i) => {
    const ox = (i % perRow) * pitch;
    const oz = Math.floor(i / perRow) * 6;
    putVoxels(s, it.voxels, it.cw, it.cd, ox, 0, oz, 0, it.accent ?? 'clay');
    grow(s, ox, oz, ox + it.cw, oz + it.cd, it.h * FINE);
    s.labels.push({ text: `${it.id} ${it.cw}x${it.cd} h${it.h} (${it.voxels.length})`, x: ox + it.cw / 2, y: it.h * FINE + 0.5, z: oz + it.cd / 2 });
  });
  s.maxX = Math.max(s.maxX, (perRow - 1) * pitch + 4);
  addGround(s, 1);
  return s;
}

function characterScene(): Scene {
  const s = newScene();
  const accents: Role[] = ['clay', 'sea', 'sage', 'honey'];
  accents.forEach((a, i) => {
    putVoxels(s, CHARACTER.parts.flatMap((p) => p.voxels), 2, 2, i * 3, 0, 0, 0, a);
    grow(s, i * 3, 0, i * 3 + 2, 2, 3);
  });
  addGround(s, 1);
  return s;
}

// ------------------------------------------------------------------ stage

const CAP = 26000;
const CELL_CAP = 4000;

class ModelsStage extends PixelStage {
  az = 0.62;
  el = 0.55;
  private pal: Palette = makePalette(0.65);
  private vox: THREE.InstancedMesh;
  private cells: THREE.InstancedMesh;
  private base: THREE.Mesh;
  private lights: ReturnType<typeof addLights>;
  private target = new THREE.Vector3();
  private rad = 10;
  private halfY = 5;
  private labelEls: HTMLElement[] = [];
  private labelData: Label[] = [];
  private tmpV = new THREE.Vector3();
  private col = new THREE.Color();
  private m4 = new THREE.Matrix4();
  labelHost: HTMLElement | null = null;

  constructor(canvas: HTMLCanvasElement, px: number) {
    super(canvas, { px });
    this.animate = false;
    this.setPalette(this.pal, plainSky(this.pal));
    this.lights = addLights(this.scene, 24);
    this.vox = new THREE.InstancedMesh(BOX, lambert(), CAP);
    this.vox.castShadow = true;
    this.vox.receiveShadow = true;
    this.vox.frustumCulled = false;
    this.vox.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    this.vox.count = 0;
    this.cells = new THREE.InstancedMesh(BOX, lambert(), CELL_CAP);
    this.cells.receiveShadow = true;
    this.cells.frustumCulled = false;
    this.cells.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CELL_CAP * 3), 3);
    this.cells.count = 0;
    this.base = new THREE.Mesh(BOX, lambert());
    this.base.receiveShadow = true;
    this.scene.add(this.vox, this.cells, this.base);
  }

  private color(role: Role): THREE.Color {
    return this.col.copy(this.pal[role]);
  }

  show(s: Scene, ground: Role): void {
    const m = this.m4;
    let n = 0;
    for (const v of s.voxels) {
      if (n >= CAP) break;
      m.makeScale(FINE, FINE, FINE).setPosition(v.x + FINE / 2, v.y + FINE / 2, v.z + FINE / 2);
      this.vox.setMatrixAt(n, m);
      this.vox.setColorAt(n, this.color(v.role));
      n++;
    }
    this.vox.count = n;
    this.vox.instanceMatrix.needsUpdate = true;
    if (this.vox.instanceColor) this.vox.instanceColor.needsUpdate = true;
    let c = 0;
    for (const t of s.cells) {
      if (c >= CELL_CAP) break;
      m.makeScale(0.94, 0.2, 0.94).setPosition(t.x + 0.5, -0.1, t.z + 0.5);
      this.cells.setMatrixAt(c, m);
      this.cells.setColorAt(c, this.color(ground));
      c++;
    }
    this.cells.count = c;
    this.cells.instanceMatrix.needsUpdate = true;
    if (this.cells.instanceColor) this.cells.instanceColor.needsUpdate = true;
    const w = s.maxX - s.minX;
    const d = s.maxZ - s.minZ;
    this.base.scale.set(w, 0.4, d);
    this.base.position.set((s.minX + s.maxX) / 2, -0.25, (s.minZ + s.maxZ) / 2);
    (this.base.material as THREE.MeshLambertMaterial).color.copy(this.pal.moss);

    this.target.set((s.minX + s.maxX) / 2, Math.max(1, s.maxY / 2), (s.minZ + s.maxZ) / 2);
    this.rad = Math.hypot(w, d) / 2;
    this.halfY = Math.max(2, s.maxY / 2 + 0.5);
    const sh = this.lights.sun.shadow.camera;
    sh.left = -this.rad - 2;
    sh.right = this.rad + 2;
    sh.top = this.rad + 2;
    sh.bottom = -this.rad - 2;
    sh.updateProjectionMatrix();

    this.labelData = s.labels;
    this.rebuildLabels();
    this.fit();
    this.place();
    this.dirty = true;
  }

  private rebuildLabels(): void {
    const host = this.labelHost;
    if (!host) return;
    for (const e of this.labelEls) e.remove();
    this.labelEls = this.labelData.map((l) => {
      const e = document.createElement('div');
      e.textContent = l.text;
      Object.assign(e.style, {
        position: 'absolute', left: '0', top: '0', font: '600 11px var(--mono, monospace)', color: '#2B1F1C', background: 'rgba(247,236,211,0.85)',
        padding: '1px 4px', whiteSpace: 'nowrap', pointerEvents: 'none', transform: 'translate(-50%, 0)',
      });
      host.appendChild(e);
      return e;
    });
  }

  protected override onResize(): void {
    this.fit();
    this.place();
  }

  private fit(): void {
    if (!this.cssW) return;
    const c = this.cam as THREE.OrthographicCamera;
    const asp = this.cssW / this.cssH;
    const needH = 2 * (this.rad * Math.sin(this.el) + this.halfY * Math.cos(this.el));
    const needW = 2 * this.rad;
    const H = Math.max(needH, needW / asp) * 1.06;
    c.left = (-H * asp) / 2;
    c.right = (H * asp) / 2;
    c.top = H / 2;
    c.bottom = -H / 2;
    c.updateProjectionMatrix();
  }

  place(): void {
    const D = 60;
    const t = this.target;
    const c = this.cam;
    c.position.set(t.x + D * Math.cos(this.el) * Math.sin(this.az), t.y + D * Math.sin(this.el), t.z + D * Math.cos(this.el) * Math.cos(this.az));
    c.lookAt(t);
    c.updateMatrixWorld();
    const la = this.az - 1.0;
    const le = 0.95;
    const L = this.lights.sun;
    L.position.set(t.x + 40 * Math.cos(le) * Math.sin(la), t.y + 40 * Math.sin(le), t.z + 40 * Math.cos(le) * Math.cos(la));
    L.target.position.copy(t);
    L.target.updateMatrixWorld();
    this.dirty = true;
  }

  override dispose(): void {
    for (const e of this.labelEls) e.remove();
    super.dispose();
  }

  override draw(): void {
    super.draw();
    this.labelData.forEach((l, i) => {
      const e = this.labelEls[i];
      if (!e) return;
      const p = this.project(this.tmpV.set(l.x, l.y, l.z));
      e.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, 0)`;
    });
  }
}

// ------------------------------------------------------------------ page

const GROUNDS: Role[] = ['sage', 'honey', 'cream', 'sea'];
const VIEWS = ['houses', 'props', 'furniture', 'character'] as const;
type View = (typeof VIEWS)[number];

function readQuery() {
  const q = new URLSearchParams(window.location.search);
  const role = (k: string, d: Role): Role => (ROLES.includes(q.get(k) as Role) ? (q.get(k) as Role) : d);
  const view = (VIEWS as readonly string[]).includes(q.get('view') ?? '') ? (q.get('view') as View) : 'houses';
  return {
    view,
    page: Number(q.get('page') ?? 0) || 0,
    kit: q.get('kit') ?? 'all',
    wall: role('wall', 'cream'),
    roof: role('roof', 'clay'),
    trim: role('trim', 'umber'),
    ground: role('ground', 'sage'),
    az: q.has('az') ? Number(q.get('az')) : undefined,
    el: q.has('el') ? Number(q.get('el')) : undefined,
    px: Number(q.get('px') ?? 3) || 3,
    roofOn: q.get('noroof') !== '1',
    furnish: q.get('furnish') === '1',
  };
}

const sel: React.CSSProperties = { font: '600 14px var(--body)', padding: '4px 6px', minHeight: 32 };

export default function Dev() {
  const [init] = useState(readQuery);
  const [view, setView] = useState<View>(init.view);
  const [page, setPage] = useState(init.page);
  const [kit, setKit] = useState(init.kit);
  const [wall, setWall] = useState<Role>(init.wall);
  const [roof, setRoof] = useState<Role>(init.roof);
  const [trim, setTrim] = useState<Role>(init.trim);
  const [ground, setGround] = useState<Role>(init.ground);
  const [roofOn, setRoofOn] = useState(init.roofOn);
  const [furnish, setFurnish] = useState(init.furnish);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<ModelsStage | null>(null);
  const lastView = useRef<View | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const st = new ModelsStage(cv, init.px);
    st.labelHost = hostRef.current;
    stageRef.current = st;
    lastView.current = null;
    let down = false;
    let lx = 0;
    const onDown = (e: PointerEvent) => {
      down = true;
      lx = e.clientX;
      cv.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      st.az -= (e.clientX - lx) * 0.011;
      lx = e.clientX;
      st.place();
    };
    const onUp = () => (down = false);
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    return () => {
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      st.dispose();
      stageRef.current = null;
    };
  }, [init]);

  const list = view === 'props' ? PROPS : FURNITURE;
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const scene = useMemo(() => {
    if (view === 'houses') return houseScene({ kit: kit as HouseKitId, wall, roof, trim, roofOn, furnish });
    if (view === 'character') return characterScene();
    return itemScene(list, Math.min(page, pages - 1));
  }, [view, kit, wall, roof, trim, roofOn, furnish, list, page, pages]);

  useEffect(() => {
    const st = stageRef.current;
    if (!st) return;
    // items are easier to judge from higher up and nearly head on
    if (lastView.current !== view) {
      lastView.current = view;
      const items = view === 'props' || view === 'furniture';
      st.az = init.az ?? (items ? 0.3 : 0.62);
      st.el = init.el ?? (items ? 0.75 : 0.55);
    }
    st.show(scene, ground);
  }, [scene, ground, view, init]);

  const roles = (v: Role, set: (r: Role) => void, label: string) => (
    <label style={{ display: 'flex', gap: 4, alignItems: 'center', font: '600 13px var(--body)' }}>
      {label}
      <select value={v} onChange={(e) => set(e.target.value as Role)} style={sel}>
        {PICKABLE.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
    </label>
  );

  return (
    <main className="app" style={{ padding: 12, display: 'grid', gap: 10, alignContent: 'start' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <h1 style={{ font: '800 20px var(--display)', margin: 0 }}>Home models</h1>
        <select value={view} onChange={(e) => { setView(e.target.value as View); setPage(0); }} style={sel} aria-label="Show">
          {VIEWS.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        {view === 'houses' && (
          <>
            <select value={kit} onChange={(e) => setKit(e.target.value)} style={sel} aria-label="House kit">
              <option value="all">all kits</option>
              {HOUSE_KITS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
            {roles(wall, setWall, 'wall')}
            {roles(roof, setRoof, 'roof')}
            {roles(trim, setTrim, 'trim')}
            <label style={{ font: '600 13px var(--body)' }}><input type="checkbox" checked={roofOn} onChange={(e) => setRoofOn(e.target.checked)} /> roof</label>
            <label style={{ font: '600 13px var(--body)' }}><input type="checkbox" checked={furnish} onChange={(e) => setFurnish(e.target.checked)} /> furnish</label>
          </>
        )}
        {(view === 'props' || view === 'furniture') && (
          <span style={{ display: 'flex', gap: 6, alignItems: 'center', font: '600 13px var(--body)' }}>
            <button type="button" className="btn small alt" disabled={page <= 0} onClick={() => setPage(page - 1)}>Prev</button>
            page {Math.min(page, pages - 1) + 1} / {pages}
            <button type="button" className="btn small alt" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
          </span>
        )}
        <label style={{ display: 'flex', gap: 4, alignItems: 'center', font: '600 13px var(--body)' }}>
          ground
          <select value={ground} onChange={(e) => setGround(e.target.value as Role)} style={sel}>
            {GROUNDS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <span style={{ font: '500 12px var(--body)' }}>drag to turn</span>
      </div>
      <div className="panel" style={{ position: 'relative', overflow: 'hidden', height: 'min(78vh, 760px)', touchAction: 'none' }}>
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated', cursor: 'grab' }} />
        <div ref={hostRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} />
      </div>
    </main>
  );
}
