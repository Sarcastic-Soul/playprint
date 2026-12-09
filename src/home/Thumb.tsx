// Catalog thumbnails in the same dithered pixel style as the world. One
// hidden stage renders each model once per biome and caches a PNG.
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { BOX, PixelStage, addLights, lambert } from '../pixel/PixelStage';
import { ROLES, plainSky, type Palette, type Role } from '../pixel/palette';
import { BIOMES } from './biomes';
import { buildHouse } from './models';
import { FINE, type BiomeId, type HouseSpec, type ItemModel, type VoxelRole } from './types';

const SIZE = 84;
const CAP = 2600;
const cache = new Map<string, string>();
const waiting = new Map<string, Array<(url: string) => void>>();
const queue: { key: string; model: ItemModel; biome: BiomeId; size: number }[] = [];
let stage: ThumbStage | null = null;
let busy = false;

const SLOT_DEFAULT: Record<string, Role> = { wall: 'cream', roof: 'clay', trim: 'umber' };

class ThumbStage extends PixelStage {
  private mesh: THREE.InstancedMesh;
  private biome: BiomeId | null = null;
  private pal = {} as Palette;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas, { px: 2 });
    this.animate = false;
    addLights(this.scene, 10);
    this.mesh = new THREE.InstancedMesh(BOX, lambert(), CAP);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    this.scene.add(this.mesh);
    for (const k of ROLES) this.pal[k] = new THREE.Color();
  }

  render(model: ItemModel, biome: BiomeId): string {
    if (biome !== this.biome) {
      this.biome = biome;
      const b = BIOMES[biome];
      for (const k of ROLES) this.pal[k].set((b.warm as Record<Role, string>)[k]);
      this.setPalette(this.pal, plainSky(this.pal));
    }
    const mat = new THREE.Matrix4();
    const n = Math.min(model.voxels.length, CAP);
    const cx = model.w / 2;
    const cz = model.d / 2;
    for (let i = 0; i < n; i++) {
      const v = model.voxels[i];
      mat.makeScale(FINE, FINE, FINE).setPosition((v.x + 0.5 - cx) * FINE, (v.y + 0.5) * FINE, (v.z + 0.5 - cz) * FINE);
      this.mesh.setMatrixAt(i, mat);
      const role = resolveRole(v.role, model);
      this.mesh.setColorAt(i, this.pal[role]);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;

    // iso camera fitted to the model
    const r = (Math.hypot(model.w, model.d) / 2) * FINE;
    const hh = model.h * FINE;
    const cam = this.cam as THREE.OrthographicCamera;
    const half = Math.max(r * 1.05, (hh + r) * 0.62) + 0.25;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.updateProjectionMatrix();
    const target = new THREE.Vector3(0, hh * 0.45, 0);
    const az = 0.62;
    const el = 0.55;
    cam.position.set(target.x + 60 * Math.cos(el) * Math.sin(az), target.y + 60 * Math.sin(el), target.z + 60 * Math.cos(el) * Math.cos(az));
    cam.lookAt(target);
    cam.updateMatrixWorld();
    this.resize();
    this.draw();
    return this.canvas.toDataURL('image/png');
  }
}

function resolveRole(role: VoxelRole, m: ItemModel): Role {
  if (role === 'accent') return m.accent ?? 'clay';
  return (SLOT_DEFAULT[role] as Role | undefined) ?? (role as Role);
}

function pump() {
  if (busy || !queue.length) return;
  busy = true;
  requestAnimationFrame(() => {
    if (!stage) {
      const cv = document.createElement('canvas');
      cv.style.cssText = `position:fixed;left:-${SIZE * 4}px;top:0;width:${SIZE}px;height:${SIZE}px;pointer-events:none`;
      cv.setAttribute('aria-hidden', 'true');
      document.body.appendChild(cv);
      stage = new ThumbStage(cv);
    }
    // a few per frame keeps scrolling smooth
    for (let k = 0; k < 4 && queue.length; k++) {
      const job = queue.shift()!;
      let url = '';
      try {
        stage.canvas.style.width = stage.canvas.style.height = `${job.size}px`;
        url = stage.render(job.model, job.biome);
      } catch {
        url = '';
      }
      cache.set(job.key, url);
      for (const cb of waiting.get(job.key) ?? []) cb(url);
      waiting.delete(job.key);
    }
    busy = false;
    pump();
  });
}

function request(model: ItemModel, biome: BiomeId, size: number, cb: (url: string) => void): void {
  const key = `${biome}:${model.id}:${size}`;
  const hit = cache.get(key);
  if (hit !== undefined) return cb(hit);
  const list = waiting.get(key);
  if (list) return void list.push(cb);
  waiting.set(key, [cb]);
  queue.push({ key, model, biome, size });
  pump();
}

export function Thumb({ model, biome, size = SIZE }: { model: ItemModel; biome: BiomeId; size?: number }) {
  const key = `${biome}:${model.id}:${size}`;
  const [src, setSrc] = useState(() => cache.get(key) ?? '');
  useEffect(() => {
    let live = true;
    request(model, biome, size, (url) => { if (live) setSrc(url); });
    return () => { live = false; };
  }, [model, biome, size]);
  return src ? <img className="thumb" src={src} alt="" width={size} height={size} /> : <span className="thumb" style={{ width: size, height: size }} aria-hidden />;
}

/** A whole house (body and roof) as a model, so it can use the same thumbnails. */
export function houseModel(spec: HouseSpec): ItemModel {
  const h = buildHouse(spec);
  const voxels = [...h.body, ...h.roof];
  return {
    id: `house-${spec.kit}-${spec.wall}-${spec.roof}-${spec.trim}`,
    name: spec.kit,
    kind: 'prop',
    group: 'house',
    w: h.cw * 2,
    d: h.cd * 2,
    h: Math.max(...voxels.map((v) => v.y)) + 1,
    cw: h.cw,
    cd: h.cd,
    voxels,
  };
}
