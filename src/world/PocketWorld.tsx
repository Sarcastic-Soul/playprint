// <PocketWorld /> shows the player's voxel island. It owns one WorldStage (one
// WebGL context), feeds it generated worlds, and can draw pixel tags with
// leader lines on top. Dispose happens on unmount.
import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type Ref } from 'react';
import type { PortraitParams } from '../engine/profile';
import { generateWorld, type BuiltFlags, type Pt, type World } from './generate';
import { worldDescription, worldLabels, type WorldLabel } from './labels';
import { WorldStage } from './WorldStage';

export interface PocketWorldHandle {
  /** A PNG data URL of the finished island, or null if there is no WebGL. */
  toPNG(): string | null;
}

export interface PocketWorldProps {
  params: PortraitParams;
  built: BuiltFlags;
  /** hero: home screen. mini: small corner card. full: result screen (room for labels). */
  size?: 'hero' | 'mini' | 'full';
  /** Pixel tags with leader lines. Ignored for the mini size. */
  labels?: boolean;
  /** Drag to turn the island. Default true except for mini. */
  interactive?: boolean;
  ariaLabel?: string;
  /** Starting turn of the camera in radians (default depends on size). */
  az?: number;
  /** Changes the terrain noise. Same seed, same island. */
  seed?: string;
  /** Slow turn on its own. Default true. */
  spin?: boolean;
  /** Grow the first world in on mount. Default true. */
  animateIn?: boolean;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<PocketWorldHandle>;
}

// el: camera elevation in radians (lower = more like a diorama). pad: room around the island.
const SIZES = {
  hero: { w: '100%', h: 420, px: 3, el: 0.5, pad: 1.03, az: 0.62 },
  full: { w: '100%', h: 460, px: 3, el: 0.4, pad: 1.04, az: 0.55 },
  mini: { w: 128, h: 128, px: 2, el: 0.5, pad: 1.04, az: 0.9 },
} as const;

export function PocketWorld({
  params, built, size = 'hero', labels = false, interactive, ariaLabel = 'Your pocket world', seed = '',
  spin = true, animateIn = true, az, className, style, ref,
}: PocketWorldProps) {
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<WorldStage | null>(null);
  const [failed, setFailed] = useState(false);
  const descId = useId();
  const canInteract = interactive ?? size !== 'mini';

  const world = useMemo(
    () => generateWorld(params, built, seed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params.shape, params.texture, params.warmth, params.edge, params.motion, built.shape, built.texture, built.color, built.motion, seed],
  );
  const description = useMemo(() => worldDescription(world), [world]);

  // create and dispose the stage (a fresh canvas each time, so a lost context is never reused)
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const cfg = SIZES[size];
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel';
    canvas.setAttribute('role', 'img');
    el.appendChild(canvas);
    let s: WorldStage | null = null;
    try {
      s = new WorldStage(canvas, { px: cfg.px, elevation: cfg.el, pad: cfg.pad, az: az ?? cfg.az, interactive: canInteract, spin, animateIn });
      s.setWorld(world);
      setFailed(false);
    } catch (e) {
      console.warn('PocketWorld: WebGL is not available', e);
      s = null;
      setFailed(true);
    }
    setStage(s);
    return () => {
      setStage(null);
      s?.dispose();
      canvas.remove();
    };
    // the world is applied by the effect below; only these settings need a new stage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, canInteract, spin, animateIn, az]);

  useEffect(() => {
    if (stage && stage.world !== world) stage.setWorld(world);
  }, [stage, world]);

  useEffect(() => {
    const c = stage?.canvas;
    if (!c) return;
    c.setAttribute('aria-label', ariaLabel);
    c.setAttribute('aria-describedby', descId);
  }, [stage, ariaLabel, descId]);

  useImperativeHandle(ref, () => ({ toPNG: () => stage?.toPNG() ?? null }), [stage]);

  const cfg = SIZES[size];
  const box: CSSProperties = { position: 'relative', width: cfg.w, height: cfg.h, overflow: 'hidden', ...style };

  return (
    <div ref={host} className={className} style={box}>
      <span id={descId} className="sr">{description}</span>
      {failed && (
        <div role="img" aria-label={`${ariaLabel}. ${description}`} style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 16, textAlign: 'center', background: 'var(--paper-2)', font: '500 12px var(--mono)' }}>
          {description}
        </div>
      )}
      {labels && size !== 'mini' && stage && <LabelLayer stage={stage} world={world} />}
    </div>
  );
}

// ------------------------------------------------------------------ labels
//
// Four tags sit in the four corners of the box. Each leader line is built from at most two
// straight, axis-aligned pieces (one bend) and ends in a square pin on the feature. For every
// tag and corner we keep the three cheapest routes, then pick the corner assignment and routes
// with the lowest total cost. Cost is line length plus heavy penalties for crossing another
// line, running through another tag, or running over the island body (checked against a
// coarse map of where the voxels are on screen).

type Slot = { left: boolean; top: boolean };
const SLOTS: Slot[] = [
  { left: true, top: true },
  { left: false, top: true },
  { left: true, top: false },
  { left: false, top: false },
];
const MARGIN = 8;
const INK = '#2B1F1C';
const CELL = 4; // px per cell of the island map
const KEEP = 3; // routes kept per tag and corner

interface Seg { x1: number; y1: number; x2: number; y2: number }
interface Rect { l: number; r: number; t: number; b: number }
interface Route { segs: Seg[]; d: string; px: number; py: number; cost: number }

const segRect = (s: Seg, pad: number): Rect => ({
  l: Math.min(s.x1, s.x2) - pad, r: Math.max(s.x1, s.x2) + pad,
  t: Math.min(s.y1, s.y2) - pad, b: Math.max(s.y1, s.y2) + pad,
});
// the pieces are axis-aligned, so a padded box test is exact
const overlap = (a: Rect, b: Rect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function LabelLayer({ stage, world }: { stage: WorldStage; world: World }) {
  const labels = useMemo(() => worldLabels(world), [world]);
  const tagEls = useRef<(HTMLDivElement | null)[]>([]);
  const pathEls = useRef<(SVGPathElement | null)[]>([]);
  const pinEls = useRef<(SVGRectElement | null)[]>([]);
  const mem = useRef({ slot: [] as number[], tw: 0, hs: [] as number[], key: '', map: new Uint8Array(0) });

  useEffect(() => {
    const out = { x: 0, y: 0 };
    const layout = () => {
      const W = stage.cssW;
      const Hh = stage.cssH;
      const n = labels.length;
      if (!W || !n) return;
      const m = mem.current;
      const tw = Math.max(98, Math.min(138, Math.round(W * 0.31)));
      const key = labels.map((l) => l.title).join('|');
      if (m.tw !== tw || m.key !== key) {
        m.tw = tw;
        m.key = key;
        m.hs = labels.map((_, i) => {
          const el = tagEls.current[i];
          if (!el) return 40;
          el.style.width = `${tw}px`;
          return el.offsetHeight;
        });
      }

      // where the island is on screen: a coarse map of the solid voxels
      const gw = Math.ceil(W / CELL);
      const gh = Math.ceil(Hh / CELL);
      if (m.map.length !== gw * gh) m.map = new Uint8Array(gw * gh);
      const map = m.map;
      map.fill(0);
      const cam = stage.cam as { top: number; bottom: number };
      const ppu = Hh / Math.max(1, cam.top - cam.bottom);
      const half = Math.max(1, Math.ceil((ppu * 0.6) / CELL));
      for (const v of world.voxels) {
        stage.projectInto(v, out);
        const cx = Math.floor(out.x / CELL);
        const cy = Math.floor(out.y / CELL);
        for (let yy = Math.max(0, cy - half); yy <= Math.min(gh - 1, cy + half); yy++) {
          const row = yy * gw;
          for (let xx = Math.max(0, cx - half); xx <= Math.min(gw - 1, cx + half); xx++) map[row + xx] = 1;
        }
      }
      const onBody = (x: number, y: number) => {
        const xx = Math.floor(x / CELL);
        const yy = Math.floor(y / CELL);
        return xx >= 0 && yy >= 0 && xx < gw && yy < gh && map[yy * gw + xx] === 1;
      };

      const cands: { x: number; y: number }[][] = labels.map((l) => candidates(world, l).map((p) => {
        stage.projectInto(p, out);
        return { x: out.x, y: out.y };
      }));
      const rect = (slot: Slot, h: number): Rect => {
        const l = slot.left ? MARGIN : W - MARGIN - tw;
        const t = slot.top ? MARGIN : Hh - MARGIN - h;
        return { l, r: l + tw, t, b: t + h };
      };

      const cost = (segs: Seg[], px: number, py: number, own: Rect): number => {
        let c = 0;
        let bodyHits = 0;
        for (const s of segs) {
          const len = Math.abs(s.x2 - s.x1) + Math.abs(s.y2 - s.y1);
          c += len;
          const steps = Math.max(1, Math.round(len / CELL));
          for (let k = 0; k <= steps; k++) {
            const x = s.x1 + ((s.x2 - s.x1) * k) / steps;
            const y = s.y1 + ((s.y2 - s.y1) * k) / steps;
            if (Math.hypot(x - px, y - py) > 16 && onBody(x, y)) bodyHits++; // the last stretch is on the feature itself
          }
        }
        c += (segs.length - 1) * 40 + bodyHits * 5;
        if (px > own.l - 6 && px < own.r + 6 && py > own.t - 6 && py < own.b + 6) c += 2000; // pin hidden under its tag
        if (px < 6 || py < 6 || px > W - 6 || py > Hh - 6) c += 500;
        return c;
      };

      const build = (segs: Seg[], px: number, py: number, own: Rect): Route => ({
        segs, px, py, cost: cost(segs, px, py, own),
        d: segs.map((s, k) => `${k ? 'L' : 'M'}${Math.round(s.x1)} ${Math.round(s.y1)}${k === segs.length - 1 ? ` L${Math.round(s.x2)} ${Math.round(s.y2)}` : ''}`).join(' '),
      });

      /** Cheapest few routes from the tag in this corner to any of the label's anchors. */
      const routesFor = (i: number, si: number): Route[] => {
        const tr = rect(SLOTS[si], m.hs[i]);
        const all: Route[] = [];
        for (const p of cands[i]) {
          const inside = p.x >= tr.l && p.x <= tr.r && p.y >= tr.t && p.y <= tr.b;
          if (inside) { all.push({ segs: [], d: '', px: p.x, py: p.y, cost: 1e6 }); continue; }
          if (p.x < tr.l || p.x > tr.r) {
            // out of the side, along, then down or up to the pin
            const x0 = p.x > tr.r ? tr.r : tr.l;
            const ys = clamp(p.y, tr.t + 8, tr.b - 8);
            const segs: Seg[] = [{ x1: x0, y1: ys, x2: p.x, y2: ys }];
            if (Math.abs(ys - p.y) > 0.5) segs.push({ x1: p.x, y1: ys, x2: p.x, y2: p.y });
            all.push(build(segs, p.x, p.y, tr));
          }
          if (p.y < tr.t || p.y > tr.b) {
            // out of the top or bottom, along the side, then across to the pin
            const y0 = p.y > tr.b ? tr.b : tr.t;
            const xs = clamp(p.x, tr.l + 10, tr.r - 10);
            const segs: Seg[] = [{ x1: xs, y1: y0, x2: xs, y2: p.y }];
            if (Math.abs(xs - p.x) > 0.5) segs.push({ x1: xs, y1: p.y, x2: p.x, y2: p.y });
            all.push(build(segs, p.x, p.y, tr));
          }
        }
        all.sort((a, b) => a.cost - b.cost);
        const keep: Route[] = [];
        for (const r of all) {
          if (keep.length >= KEEP) break;
          if (keep.some((k) => k.d === r.d)) continue;
          keep.push(r);
        }
        return keep;
      };
      const table: Route[][][] = labels.map((_, i) => SLOTS.map((_s, si) => routesFor(i, si)));
      const rects: Rect[][] = labels.map((_, i) => SLOTS.map((s) => rect(s, m.hs[i])));

      // try every corner assignment and route mix, keep the cheapest
      let bestCost = Infinity;
      let bestAssign: number[] = [];
      let bestRoutes: Route[] = [];
      const assign: number[] = [];
      const routes: Route[] = [];
      const taken = [false, false, false, false];
      const pairCost = (a: number, b: number): number => {
        let c = 0;
        const trb = rects[b][assign[b]];
        const tra = rects[a][assign[a]];
        const grow = (r: Rect, p: number): Rect => ({ l: r.l - p, r: r.r + p, t: r.t - p, b: r.b + p });
        for (const s of routes[a].segs) {
          const sr = segRect(s, 1);
          if (overlap(sr, grow(trb, 3))) c += 3000; // line runs through another tag
          for (const s2 of routes[b].segs) if (overlap(sr, segRect(s2, 3))) c += 3000; // lines cross or touch
        }
        for (const s of routes[b].segs) if (overlap(segRect(s, 1), grow(tra, 3))) c += 3000;
        return c;
      };
      const rec = (i: number) => {
        if (i === n) {
          let total = 0;
          for (let a = 0; a < n; a++) {
            total += routes[a].cost;
            if (m.slot[a] === assign[a]) total -= 60; // stick with the last layout
            for (let b = a + 1; b < n; b++) total += pairCost(a, b);
          }
          if (total < bestCost) {
            bestCost = total;
            bestAssign = assign.slice();
            bestRoutes = routes.slice();
          }
          return;
        }
        for (let s = 0; s < 4; s++) {
          if (taken[s]) continue;
          taken[s] = true;
          assign[i] = s;
          for (const r of table[i][s]) {
            routes[i] = r;
            rec(i + 1);
          }
          taken[s] = false;
        }
      };
      rec(0);
      if (!bestRoutes.length) return;
      m.slot = bestAssign;

      for (let i = 0; i < n; i++) {
        const tr = rects[i][bestAssign[i]];
        const el = tagEls.current[i];
        if (el) el.style.transform = `translate(${tr.l}px, ${tr.t}px)`;
        pathEls.current[i]?.setAttribute('d', bestRoutes[i].d);
        const pin = pinEls.current[i];
        if (pin) {
          pin.setAttribute('x', String(Math.round(bestRoutes[i].px) - 5));
          pin.setAttribute('y', String(Math.round(bestRoutes[i].py) - 5));
        }
      }
    };
    stage.onView = layout;
    layout();
    // tag heights change when the web fonts arrive
    let live = true;
    document.fonts?.ready.then(() => {
      if (!live) return;
      mem.current.tw = 0;
      layout();
    });
    return () => {
      live = false;
      if (stage.onView === layout) stage.onView = null;
    };
  }, [stage, world, labels]);

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, overflow: 'visible' }} shapeRendering="crispEdges">
        {labels.map((l, i) => (
          <g key={l.id}>
            <path ref={(e) => { pathEls.current[i] = e; }} fill="none" stroke={INK} strokeWidth={2} />
            <rect ref={(e) => { pinEls.current[i] = e; }} width={10} height={10} fill="var(--accent)" stroke={INK} strokeWidth={3} />
          </g>
        ))}
      </svg>
      {labels.map((l, i) => (
        <div
          key={l.id}
          ref={(e) => { tagEls.current[i] = e; }}
          style={{
            position: 'absolute', left: 0, top: 0, width: 120, boxSizing: 'border-box', padding: '3px 8px 4px',
            background: 'var(--paper-3)', border: '3px solid var(--ink)', overflowWrap: 'anywhere',
            font: '500 11.5px/1.2 var(--mono)', color: 'var(--ink)',
          }}
        >
          <b style={{ display: 'block', font: '800 14px/1.1 var(--display)', fontStretch: '85%', textTransform: 'uppercase' }}>{l.title}</b>
          {l.game}
        </div>
      ))}
    </div>
  );
}

/** World points a label can point at. The meadow label picks whichever tree is closest. */
function candidates(world: World, l: WorldLabel): Pt[] {
  if (l.anchor === 'tree') return world.anchors.trees.length ? world.anchors.trees : [world.anchors.tree];
  return [world.anchors[l.anchor]];
}
