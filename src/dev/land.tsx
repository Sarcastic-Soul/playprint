// Dev preview for the biome lands: /?dev=land
// Extra flags: &biome=jungle  &p=72,45,68,50,60 (shape,texture,warmth,edge,motion, 0..100)
// &seed=abc  &spin=0 (stop the slow turn)  &az=0.6 &el=0.55 (camera height)  &plot=0 (hide the plot outline)  &panel=0 (hide the controls)
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PortraitParams } from '../engine/profile';
import { BIOME_IDS, BIOMES, suggestBiomes } from '../home/biomes';
import { generateLand } from '../home/land';
import type { BiomeId } from '../home/types';
import { WorldStage } from '../world/WorldStage';

const DIALS: { key: keyof PortraitParams; name: string }[] = [
  { key: 'shape', name: 'Shape' },
  { key: 'texture', name: 'Texture' },
  { key: 'warmth', name: 'Warmth' },
  { key: 'edge', name: 'Edge' },
  { key: 'motion', name: 'Motion' },
];

function readQuery() {
  const q = new URLSearchParams(window.location.search);
  const p = (q.get('p') ?? '60,40,70,50,60').split(',').map((v) => Math.max(0, Math.min(100, Number(v) || 0)) / 100);
  const b = q.get('biome') as BiomeId | null;
  return {
    params: { shape: p[0] ?? 0.5, texture: p[1] ?? 0.5, warmth: p[2] ?? 0.5, edge: p[3] ?? 0.5, motion: p[4] ?? 0.5 } as PortraitParams,
    biome: b && BIOME_IDS.includes(b) ? b : ('meadow' as BiomeId),
    seed: q.get('seed') ?? '',
    spin: q.get('spin') !== '0',
    az: q.has('az') ? Number(q.get('az')) : undefined,
    el: q.has('el') ? Number(q.get('el')) : 0.55,
    plot: q.get('plot') !== '0',
    panel: q.get('panel') !== '0',
  };
}

const panel: React.CSSProperties = {
  position: 'absolute', top: 10, left: 10, width: 270, maxHeight: 'calc(100% - 20px)', overflow: 'auto',
  background: 'color-mix(in srgb, var(--paper, #f7ecd3) 92%, transparent)', border: '3px solid var(--ink, #2b1f1c)', padding: '8px 10px',
  font: '600 13px var(--body)', color: 'var(--ink, #2b1f1c)',
};

const chip = (on: boolean): React.CSSProperties => ({
  font: '700 12px var(--body)', padding: '3px 8px', cursor: 'pointer', color: on ? '#fff' : 'var(--ink, #2b1f1c)',
  background: on ? 'var(--accent, #d05a34)' : 'transparent', border: '2px solid var(--ink, #2b1f1c)', borderRadius: 0, minHeight: 0, width: 'auto',
});

export default function Dev() {
  const [init] = useState(readQuery);
  const [params, setParams] = useState<PortraitParams>(init.params);
  const [biome, setBiome] = useState<BiomeId>(init.biome);
  const [seed, setSeed] = useState(init.seed);
  const [showPlot, setShowPlot] = useState(init.plot);
  const hostRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<WorldStage | null>(null);
  const [failed, setFailed] = useState(false);
  const [stageReady, setStageReady] = useState(0);

  const { land, world } = useMemo(
    () => generateLand(params, biome, seed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params.shape, params.texture, params.warmth, params.edge, params.motion, biome, seed],
  );
  const picks = useMemo(() => suggestBiomes(params), [params]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // a fresh canvas each time, so a lost WebGL context is never reused
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Land preview');
    host.appendChild(canvas);
    let stage: WorldStage | null = null;
    try {
      stage = new WorldStage(canvas, { px: 3, elevation: init.el, pad: 1.0, az: init.az ?? 0.62, spin: init.spin, animateIn: false });
      setFailed(false);
    } catch (e) {
      console.warn('land dev: WebGL is not available', e);
      setFailed(true);
    }
    stageRef.current = stage;
    setStageReady((n) => n + 1);
    return () => {
      stage?.dispose();
      stageRef.current = null;
      canvas.remove();
    };
  }, [init.az, init.el, init.spin]);

  useEffect(() => {
    const s = stageRef.current;
    if (!s) return;
    s.setPaletteSource(BIOMES[biome].cool, BIOMES[biome].warm);
    s.setWorld(world);
  }, [world, biome, stageReady]);

  // plot outline, door-front and spawn markers, redrawn every frame (the camera turns)
  useEffect(() => {
    let raf = 0;
    const tmp = { x: 0, y: 0 };
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const s = stageRef.current;
      const svg = svgRef.current;
      if (!s || !svg) return;
      const pt = (x: number, y: number, z: number) => {
        s.projectInto({ x, y, z }, tmp);
        return `${tmp.x.toFixed(1)},${tmp.y.toFixed(1)}`;
      };
      const { plot } = land;
      const y = plot.y;
      const poly = svg.querySelector('polygon');
      const ring = svg.querySelector('polyline');
      const dot = svg.querySelector<SVGCircleElement>('circle.door');
      const sp = svg.querySelector<SVGCircleElement>('circle.spawn');
      poly?.setAttribute('points', [pt(plot.x, y, plot.z), pt(plot.x + plot.w, y, plot.z), pt(plot.x + plot.w, y, plot.z + plot.d), pt(plot.x, y, plot.z + plot.d)].join(' '));
      ring?.setAttribute('points', [pt(plot.x - 1, y, plot.z - 1), pt(plot.x + plot.w + 1, y, plot.z - 1), pt(plot.x + plot.w + 1, y, plot.z + plot.d + 1), pt(plot.x - 1, y, plot.z + plot.d + 1), pt(plot.x - 1, y, plot.z - 1)].join(' '));
      const hAt = (x: number, z: number) => land.height[(x + land.g) * 2 * land.g + (z + land.g)];
      const dx = plot.x + 4, dz = plot.z + 9;
      s.projectInto({ x: dx + 0.5, y: hAt(dx, dz) + 0.1, z: dz + 0.5 }, tmp);
      dot?.setAttribute('cx', String(tmp.x));
      dot?.setAttribute('cy', String(tmp.y));
      s.projectInto({ x: land.spawn.x + 0.5, y: hAt(land.spawn.x, land.spawn.z) + 0.1, z: land.spawn.z + 0.5 }, tmp);
      sp?.setAttribute('cx', String(tmp.x));
      sp?.setAttribute('cy', String(tmp.y));
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [land]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--paper, #f7ecd3)' }}>
      <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />
      {failed && <p style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>WebGL is not available.</p>}
      <svg ref={svgRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', display: showPlot ? 'block' : 'none' }} aria-hidden>
        <polyline fill="none" stroke="#fff" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.8" />
        <polygon fill="rgba(255,255,255,0.12)" stroke="#2b1f1c" strokeWidth="2" />
        <circle className="door" r="5" fill="#d05a34" stroke="#2b1f1c" strokeWidth="2" />
        <circle className="spawn" r="5" fill="#4f918b" stroke="#2b1f1c" strokeWidth="2" />
      </svg>

      <div style={{ ...panel, display: init.panel ? 'block' : 'none' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
          {BIOME_IDS.map((b) => (
            <button key={b} type="button" style={chip(b === biome)} onClick={() => setBiome(b)} aria-pressed={b === biome}>
              {BIOMES[b].name}
            </button>
          ))}
        </div>
        <p style={{ margin: '0 0 6px', fontWeight: 500 }}>{BIOMES[biome].blurb}</p>
        {DIALS.map((d) => (
          <div key={d.key} style={{ marginBottom: 2 }}>
            <label htmlFor={`land-${d.key}`} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{d.name}</span>
              <output className="mono">{Math.round(params[d.key] * 100)}</output>
            </label>
            <input
              id={`land-${d.key}`} type="range" min={0} max={100} value={Math.round(params[d.key] * 100)}
              onChange={(e) => setParams((p) => ({ ...p, [d.key]: Number(e.target.value) / 100 }))}
              style={{ width: '100%', accentColor: 'var(--accent)', minHeight: 24 }}
            />
          </div>
        ))}
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}>
          Seed
          <input value={seed} onChange={(e) => setSeed(e.target.value)} style={{ flex: 1, minWidth: 0, font: '600 13px var(--mono)' }} />
        </label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 28 }}>
          <input type="checkbox" checked={showPlot} onChange={(e) => setShowPlot(e.target.checked)} style={{ width: 18, height: 18 }} />
          Plot outline, door (red), spawn (teal)
        </label>
        <h2 style={{ font: '800 15px var(--display)', margin: '8px 0 4px' }}>Top 3 for these dials</h2>
        <ol style={{ margin: 0, paddingLeft: 18 }}>
          {picks.map((p) => (
            <li key={p.id} style={{ marginBottom: 4 }}>
              <button type="button" style={chip(p.id === biome)} onClick={() => setBiome(p.id)}>{BIOMES[p.id].name}</button>
              <div style={{ fontWeight: 500 }}>{p.why}</div>
            </li>
          ))}
        </ol>
        <p className="mono" style={{ margin: '6px 0 0', fontSize: 11, fontWeight: 500 }}>
          {world.voxels.length} voxels, {world.water.length} water, spawn {land.spawn.x},{land.spawn.z}
        </p>
      </div>
    </div>
  );
}
