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

const SIZES = {
  hero: { w: '100%', h: 420, px: 3, view: 27, az: 0.62 },
  full: { w: '100%', h: 460, px: 3, view: 27, az: 0.55 },
  mini: { w: 128, h: 128, px: 2, view: 25, az: 0.9 },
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
      s = new WorldStage(canvas, { px: cfg.px, view: size === 'full' && labels ? cfg.view + 3 : cfg.view, az: az ?? cfg.az, interactive: canInteract, spin, animateIn });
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
  }, [size, canInteract, spin, animateIn, labels, az]);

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

type Slot = { left: boolean; top: boolean };
const SLOTS: Slot[] = [
  { left: true, top: true },
  { left: false, top: true },
  { left: true, top: false },
  { left: false, top: false },
];
const MARGIN = 8;
const INK = '#2B1F1C';

interface Seg { x1: number; y1: number; x2: number; y2: number }
interface Route { segs: Seg[]; d: string; px: number; py: number; cost: number }

const segRect = (s: Seg, pad: number) => ({
  l: Math.min(s.x1, s.x2) - pad, r: Math.max(s.x1, s.x2) + pad,
  t: Math.min(s.y1, s.y2) - pad, b: Math.max(s.y1, s.y2) + pad,
});
const overlap = (a: { l: number; r: number; t: number; b: number }, b: { l: number; r: number; t: number; b: number }) =>
  a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

function LabelLayer({ stage, world }: { stage: WorldStage; world: World }) {
  const labels = useMemo(() => worldLabels(world), [world]);
  const tagEls = useRef<(HTMLDivElement | null)[]>([]);
  const pathEls = useRef<(SVGPathElement | null)[]>([]);
  const pinEls = useRef<(SVGRectElement | null)[]>([]);
  const mem = useRef({ slot: [] as number[], tw: 0, hs: [] as number[], key: '' });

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
      // project candidate anchor points for every label
      const cands: { x: number; y: number }[][] = labels.map((l) => candidates(world, l).map((p) => {
        stage.projectInto(p, out);
        return { x: out.x, y: out.y };
      }));
      const rect = (slot: Slot, h: number) => {
        const l = slot.left ? MARGIN : W - MARGIN - tw;
        const t = slot.top ? MARGIN : Hh - MARGIN - h;
        return { l, r: l + tw, t, b: t + h };
      };
      const route = (i: number, si: number): Route => {
        const slot = SLOTS[si];
        const h = m.hs[i];
        const tr = rect(slot, h);
        const cy = (tr.t + tr.b) / 2;
        let best: Route | null = null;
        for (const p of cands[i]) {
          let segs: Seg[];
          if (p.x >= tr.l - 4 && p.x <= tr.r + 4) {
            const y0 = slot.top ? tr.b : tr.t;
            segs = [{ x1: p.x, y1: y0, x2: p.x, y2: p.y }];
          } else {
            const x0 = p.x > tr.r ? tr.r : tr.l;
            segs = [{ x1: x0, y1: cy, x2: p.x, y2: cy }, { x1: p.x, y1: cy, x2: p.x, y2: p.y }];
          }
          let len = 0;
          for (const s of segs) len += Math.abs(s.x2 - s.x1) + Math.abs(s.y2 - s.y1);
          if (!best || len < best.cost) {
            const d = segs.map((s, k) => `${k ? 'L' : 'M'}${Math.round(s.x1)} ${Math.round(s.y1)}${k === segs.length - 1 ? ` L${Math.round(s.x2)} ${Math.round(s.y2)}` : ''}`).join(' ');
            best = { segs, d, px: p.x, py: p.y, cost: len };
          }
        }
        return best ?? { segs: [], d: '', px: -99, py: -99, cost: 0 };
      };

      // try every way to put the labels in the four corners, keep the cheapest
      let bestCost = Infinity;
      let bestAssign: number[] = [];
      let bestRoutes: Route[] = [];
      const assign: number[] = [];
      const routes: Route[] = [];
      const taken = [false, false, false, false];
      const rec = (i: number) => {
        if (i === n) {
          let cost = 0;
          for (let a = 0; a < n; a++) {
            cost += routes[a].cost;
            if (m.slot[a] === assign[a]) cost -= 50; // stick with the last layout
            const tra = rect(SLOTS[assign[a]], m.hs[a]);
            for (let b = 0; b < n; b++) {
              if (b === a) continue;
              const trb = rect(SLOTS[assign[b]], m.hs[b]);
              for (const s of routes[a].segs) {
                const sr = segRect(s, 1);
                if (overlap(sr, { l: trb.l - 2, r: trb.r + 2, t: trb.t - 2, b: trb.b + 2 })) cost += 600; // line through another tag
                if (b > a) for (const s2 of routes[b].segs) if (overlap(sr, segRect(s2, 2))) cost += 500; // lines crossing
              }
            }
            // the dot hides under its own tag
            if (routes[a].px > tra.l && routes[a].px < tra.r && routes[a].py > tra.t && routes[a].py < tra.b) cost += 400;
          }
          if (cost < bestCost) {
            bestCost = cost;
            bestAssign = assign.slice();
            bestRoutes = routes.slice();
          }
          return;
        }
        for (let s = 0; s < 4; s++) {
          if (taken[s]) continue;
          taken[s] = true;
          assign[i] = s;
          routes[i] = route(i, s);
          rec(i + 1);
          taken[s] = false;
        }
      };
      rec(0);
      m.slot = bestAssign;

      for (let i = 0; i < n; i++) {
        const tr = rect(SLOTS[bestAssign[i]], m.hs[i]);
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
    return () => {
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
            position: 'absolute', left: 0, top: 0, width: 120, padding: '3px 8px 4px',
            background: 'var(--paper-3)', border: '3px solid var(--ink)',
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
