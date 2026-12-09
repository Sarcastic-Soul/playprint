// A three.js stage that renders at low resolution, maps every pixel to the
// 8-color palette with Bayer dithering, draws ink outlines from depth edges,
// and upscales with crisp pixels. Shared by the world and the game scenes.
//
// Subclass and override update(t, dt) to animate. A single global loop
// drives every live stage and skips stages that are off-screen.
import * as THREE from 'three';
import { ROLES, type Palette, type Sky } from './palette';

THREE.ColorManagement.enabled = false; // palette and lighting share raw sRGB space

const POST_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const POST_FRAG = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 lowRes; uniform vec3 pal[8];
uniform vec3 skyTop; uniform vec3 skyMid; uniform vec3 skyBot; uniform vec3 sunCol; uniform vec3 inkC;
uniform vec3 sun; uniform float strength; uniform float edgeThr; uniform float clean;
varying vec2 vUv;
float bayer4(vec2 p){
  vec2 q = mod(p,4.0);
  int idx = int(q.y)*4 + int(q.x);
  float m[16] = float[16](0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.);
  return (m[idx]+0.5)/16.0;
}
vec3 skyCol(vec2 uv){
  float y = uv.y;
  vec3 c = mix(skyBot, skyMid, smoothstep(0.0,0.46,y));
  c = mix(c, skyTop, smoothstep(0.56,0.96,y));
  vec2 dv = (uv - sun.xy) * vec2(lowRes.x/lowRes.y, 1.0);
  float dd = length(dv);
  c = mix(c, sunCol, smoothstep(sun.z*2.7, sun.z, dd)*0.6);
  if(dd < sun.z) c = sunCol; else if(dd < sun.z + 1.3/lowRes.y) c = pal[2];
  return c;
}
void main(){
  vec2 p = floor(vUv*lowRes);
  vec2 uv = (p+0.5)/lowRes;
  vec2 tx = 1.0/lowRes;
  vec4 s = texture2D(tColor, uv);
  vec3 col = s.a > 0.5 ? s.rgb : skyCol(uv);
  float d0 = texture2D(tDepth, uv).r;
  float dn = min(min(texture2D(tDepth, uv+vec2(tx.x,0.)).r, texture2D(tDepth, uv-vec2(tx.x,0.)).r),
                 min(texture2D(tDepth, uv+vec2(0.,tx.y)).r, texture2D(tDepth, uv-vec2(0.,tx.y)).r));
  bool edge = d0 - dn > edgeThr;
  vec3 lit = col;
  if(edge) col = (s.a > 0.5) ? mix(col, inkC, 0.8) : pal[1];
  else col += (bayer4(p) - 0.5) * strength;
  float best = 1e9; vec3 r = pal[0];
  for(int i=0;i<8;i++){ vec3 dlt = col - pal[i]; float d = dot(dlt,dlt); if(d<best){best=d; r=pal[i];} }
  // "clean" (close-up views): objects keep their smooth lit color instead of
  // dithered palette steps; outlines and the dithered sky stay.
  if(!edge && s.a > 0.5) r = mix(r, lit, clean);
  gl_FragColor = vec4(r,1.0);
}`;

export const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface PixelStageOptions {
  /** CSS pixels per low-res pixel. 3 for big views, 2 for small ones. */
  px?: number;
  /** Dither strength, 0.15 to 0.3 looks right. */
  strength?: number;
}

const live = new Set<PixelStage>();
let rafId = 0;
let last = 0;
const FRAME_MS = 1000 / 30; // 30 fps is plenty for this look and saves battery

function loop(now: number) {
  rafId = requestAnimationFrame(loop);
  if (now - last < FRAME_MS - 2) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  for (const s of live) {
    if (!s.visible) continue;
    if (s.animate || s.dirty) s.frame(t, dt);
  }
}

export class PixelStage {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  cam: THREE.OrthographicCamera | THREE.PerspectiveCamera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 140);
  visible = true;
  dirty = true;
  /** When false, the stage only redraws when marked dirty. */
  animate = true;
  cssW = 0;
  cssH = 0;
  protected px: number;
  private rt: THREE.WebGLRenderTarget;
  private post: THREE.ShaderMaterial;
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private ro: ResizeObserver;
  private io: IntersectionObserver;

  constructor(canvas: HTMLCanvasElement, o: PixelStageOptions = {}) {
    this.canvas = canvas;
    this.px = o.px ?? 3;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    const depthTexture = new THREE.DepthTexture(8, 8);
    depthTexture.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(8, 8, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, depthTexture });
    this.post = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.rt.texture },
        tDepth: { value: this.rt.depthTexture },
        lowRes: { value: new THREE.Vector2(8, 8) },
        pal: { value: ROLES.map(() => new THREE.Vector3()) },
        skyTop: { value: new THREE.Color() },
        skyMid: { value: new THREE.Color() },
        skyBot: { value: new THREE.Color() },
        sunCol: { value: new THREE.Color() },
        inkC: { value: new THREE.Color() },
        sun: { value: new THREE.Vector3(0.7, 0.55, 0.1) },
        strength: { value: o.strength ?? 0.22 },
        edgeThr: { value: 1.5 / 139 },
        clean: { value: 0 },
      },
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver((es) => {
      this.visible = es[es.length - 1].isIntersecting;
      if (this.visible) this.dirty = true;
    });
    this.io.observe(canvas);
    live.add(this);
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  setPalette(pal: Palette, sky: Sky): void {
    const u = this.post.uniforms;
    ROLES.forEach((k, i) => (u.pal.value[i] as THREE.Vector3).set(pal[k].r, pal[k].g, pal[k].b));
    u.skyTop.value.copy(sky.top);
    u.skyMid.value.copy(sky.mid);
    u.skyBot.value.copy(sky.bot);
    u.sunCol.value.copy(sky.sunCol);
    u.inkC.value.copy(pal.ink);
    u.sun.value.set(...sky.sun);
    this.dirty = true;
  }

  /** 0 = dithered palette look, 1 = smooth shading on objects (for close-ups). */
  setClean(v: number): void {
    if (this.post.uniforms.clean.value === v) return;
    this.post.uniforms.clean.value = v;
    this.dirty = true;
  }

  /** CSS pixels per low-res pixel. */
  setPixelSize(px: number): void {
    if (px === this.px) return;
    this.px = px;
    this.resize();
  }

  /** Depth-edge threshold depends on the camera's near/far range. */
  setEdgeThreshold(v: number): void {
    this.post.uniforms.edgeThr.value = v;
  }

  resize(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.cssW = w;
    this.cssH = h;
    const lw = Math.max(8, Math.round(w / this.px));
    const lh = Math.max(8, Math.round(h / this.px));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.rt.setSize(lw, lh);
    this.post.uniforms.lowRes.value.set(lw, lh);
    this.onResize(w / h);
    this.dirty = true;
  }

  /** Override to refit the camera. */
  protected onResize(_aspect: number): void {}

  /** Override to animate. Called at up to 30 fps while visible. */
  update(_t: number, _dt: number): void {}

  draw(): void {
    if (!this.cssW) return;
    this.renderer.setRenderTarget(this.rt);
    this.renderer.clear();
    this.renderer.render(this.scene, this.cam);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
    this.dirty = false;
  }

  frame(t: number, dt: number): void {
    this.update(t, dt);
    this.draw();
  }

  /** Project a world point to CSS pixels inside the canvas (for labels). */
  project(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.cam);
    return { x: (p.x * 0.5 + 0.5) * this.cssW, y: (1 - (p.y * 0.5 + 0.5)) * this.cssH };
  }

  dispose(): void {
    live.delete(this);
    this.ro.disconnect();
    this.io.disconnect();
    this.rt.dispose();
    this.post.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
    });
    this.renderer.dispose();
    if (live.size === 0 && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }
}

/** Shared voxel geometry and a white Lambert material (instance colors tint it). */
export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const lambert = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: 0xffffff });

/** Hemisphere + shadow-casting sun, as used in the mockup. */
export function addLights(scene: THREE.Scene, shadowSize: number, amb = 0.74) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xe3d3b8, amb * Math.PI);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 0.54 * Math.PI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const c = sun.shadow.camera;
  c.left = -shadowSize;
  c.right = shadowSize;
  c.top = shadowSize;
  c.bottom = -shadowSize;
  c.near = 1;
  c.far = 110;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  return { hemi, sun };
}
