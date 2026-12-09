// Dev preview for the Pocket World: /?dev=world
// Extra flags: &built=1010 (shape,texture,color,motion), &p=70,45,68,50,60 (0..100 each),
// &demo=1 builds the four parts one by one.
import { useEffect, useRef, useState } from 'react';
import type { PortraitParams } from '../engine/profile';
import { PocketWorld, type PocketWorldHandle } from '../world/PocketWorld';
import type { BuiltFlags } from '../world/generate';

const DIALS: { key: keyof PortraitParams; name: string; hint: string }[] = [
  { key: 'shape', name: 'Shape', hint: 'risk, peaks' },
  { key: 'texture', name: 'Texture', hint: 'impulse, scatter' },
  { key: 'warmth', name: 'Warmth', hint: 'fairness, light, islet' },
  { key: 'edge', name: 'Edge', hint: 'enforcement, fence' },
  { key: 'motion', name: 'Motion', hint: 'persistence, speed' },
];
const PARTS: { key: keyof BuiltFlags; name: string }[] = [
  { key: 'shape', name: 'Pump It' },
  { key: 'texture', name: 'Bomb Squad' },
  { key: 'color', name: 'Split the Pot' },
  { key: 'motion', name: 'The Stuck Lock' },
];

function readQuery() {
  const q = new URLSearchParams(window.location.search);
  const p = (q.get('p') ?? '72,45,68,50,60').split(',').map((v) => Math.max(0, Math.min(100, Number(v) || 0)) / 100);
  const b = q.get('built') ?? '1111';
  return {
    params: { shape: p[0] ?? 0.5, texture: p[1] ?? 0.5, warmth: p[2] ?? 0.5, edge: p[3] ?? 0.5, motion: p[4] ?? 0.5 } as PortraitParams,
    built: { shape: b[0] === '1', texture: b[1] === '1', color: b[2] === '1', motion: b[3] === '1' } as BuiltFlags,
    demo: q.get('demo') === '1',
    az: q.has('az') ? Number(q.get('az')) : undefined,
    spin: q.get('spin') !== '0',
  };
}

const FILL: React.CSSProperties = { width: '100%', height: '100%' };
const h2: React.CSSProperties = { font: '800 20px var(--display)', fontStretch: '85%', margin: '0 0 8px' };

export default function Dev() {
  const [init] = useState(readQuery);
  const [params, setParams] = useState<PortraitParams>(init.params);
  const [built, setBuilt] = useState<BuiltFlags>(init.demo ? { shape: false, texture: false, color: false, motion: false } : init.built);
  const [png, setPng] = useState<string | null>(null);
  const fullRef = useRef<PocketWorldHandle>(null);

  // &demo=1: build the parts one by one so the grow-in is easy to watch
  useEffect(() => {
    if (!init.demo) return;
    const keys: (keyof BuiltFlags)[] = ['shape', 'texture', 'color', 'motion'];
    const ids = keys.map((k, i) => window.setTimeout(() => setBuilt((b) => ({ ...b, [k]: true })), 1500 + i * 1500));
    return () => ids.forEach(clearTimeout);
  }, [init.demo]);

  const setAll = (v: boolean) => setBuilt({ shape: v, texture: v, color: v, motion: v });

  return (
    <main className="app" style={{ padding: 16, display: 'grid', gap: 18, alignContent: 'start' }}>
      <h1 className="display" style={{ fontSize: 34 }}>Pocket World</h1>

      <section>
        <h2 style={h2}>Hero (home, 470 tall)</h2>
        <div className="panel" style={{ overflow: 'hidden', height: 470 }}>
          <PocketWorld params={params} built={built} size="hero" style={FILL} az={init.az} spin={init.spin} ariaLabel="Your pocket world" />
        </div>
      </section>

      <section>
        <h2 style={h2}>Card screen (300 tall)</h2>
        <div className="panel" style={{ overflow: 'hidden', height: 300 }}>
          <PocketWorld params={params} built={built} size="hero" style={FILL} az={init.az} spin={init.spin} ariaLabel="Your world so far" />
        </div>
      </section>

      <section className="panel" style={{ padding: '10px 14px 12px' }}>
        <h2 style={h2}>Dials</h2>
        {DIALS.map((d) => (
          <div key={d.key} style={{ marginBottom: 4 }}>
            <label htmlFor={`dial-${d.key}`} style={{ display: 'flex', justifyContent: 'space-between', font: '700 13px var(--body)' }}>
              <span>{d.name} <em style={{ fontWeight: 500, fontStyle: 'normal', color: 'var(--ink-soft)', fontSize: 12 }}>{d.hint}</em></span>
              <output className="mono">{Math.round(params[d.key] * 100)}</output>
            </label>
            <input
              id={`dial-${d.key}`} type="range" min={0} max={100} value={Math.round(params[d.key] * 100)}
              onChange={(e) => setParams((p) => ({ ...p, [d.key]: Number(e.target.value) / 100 }))}
              style={{ width: '100%', accentColor: 'var(--accent)', minHeight: 28 }}
            />
          </div>
        ))}
        <fieldset style={{ border: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: 6 }}>
          <legend className="sr">Built parts</legend>
          {PARTS.map((p) => (
            <label key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 6, font: '600 14px var(--body)', minHeight: 32 }}>
              <input type="checkbox" checked={built[p.key]} onChange={(e) => setBuilt((b) => ({ ...b, [p.key]: e.target.checked }))} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} />
              {p.name}
            </label>
          ))}
        </fieldset>
        <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
          <button type="button" className="btn small alt" onClick={() => setAll(false)}>None</button>
          <button type="button" className="btn small alt" onClick={() => setAll(true)}>All</button>
        </div>
      </section>

      <section>
        <h2 style={h2}>Result (full, with labels)</h2>
        <div className="panel" style={{ overflow: 'hidden', height: 520 }}>
          <PocketWorld ref={fullRef} params={params} built={built} size="full" style={FILL} labels az={init.az} spin={init.spin} ariaLabel="Your finished pocket world" />
        </div>
        <button type="button" className="btn small" style={{ marginTop: 10 }} onClick={() => setPng(fullRef.current?.toPNG() ?? null)}>Export PNG</button>
        {png && <img src={png} alt="Exported pocket world" style={{ display: 'block', width: 160, margin: '10px 4px 0', border: '3px solid var(--ink)', imageRendering: 'pixelated' }} />}
      </section>

      <section>
        <h2 style={h2}>Mini (game corner card)</h2>
        <div className="panel" style={{ width: 134, overflow: 'hidden' }}>
          <PocketWorld params={params} built={built} size="mini" ariaLabel="Your world so far" />
        </div>
      </section>
    </main>
  );
}
