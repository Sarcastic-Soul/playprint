// A finished home: see the whole land, or walk around it and inside as a
// small character (tap a spot to walk there; WASD or arrow keys on laptops).
// Used on the result page, the example and shared links.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Footprints, GlobeHemisphereWest, HouseLine } from '@phosphor-icons/react';
import type { PortraitParams } from '../engine/profile';
import { BIOMES } from './biomes';
import { findPath, makeCtx, toScene, walkGrid } from './design';
import { HomeCanvas } from './HomeCanvas';
import type { CharacterPart, HomeInput, HomeStage, Pick } from './HomeStage';
import { generateLand } from './land';
import { CHARACTER } from './models';
import type { HomeDesign } from './types';
import './home.css';

export interface HomeViewHandle {
  toPNG(): string | null;
}

export const HomeView = forwardRef<HomeViewHandle, {
  params: PortraitParams;
  seed: string;
  design: HomeDesign;
  startWalking?: boolean;
  ariaLabel: string;
}>(function HomeView({ params, seed, design, startWalking = false, ariaLabel }, ref) {
  const stage = useRef<HomeStage | null>(null);
  const [mode, setMode] = useState<'home' | 'land' | 'walk'>(startWalking ? 'walk' : 'home');
  const walking = mode === 'walk';
  const show = (m: 'home' | 'land' | 'walk') => {
    if (m === 'home') stage.current?.faceFront();
    setMode(m);
  };
  const made = useMemo(() => generateLand(params, design.biome, seed), [params, design.biome, seed]);
  const ctx = useMemo(() => makeCtx(made.land, design), [made, design]);
  const scene = useMemo(() => toScene(ctx), [ctx]);
  const grid = useMemo(() => walkGrid(ctx), [ctx]);
  const character = useMemo<CharacterPart[]>(() => CHARACTER.parts.map((p) => ({
    name: p.name,
    pivot: p.pivot,
    voxels: p.voxels.map((v) => ({ ...v, role: v.role === 'accent' ? 'sea' : v.role === 'wall' || v.role === 'roof' || v.role === 'trim' ? 'clay' : v.role })),
  })), []);

  useImperativeHandle(ref, () => ({ toPNG: () => stage.current?.toPNG() ?? null }), []);

  const cellOfChar = () => {
    const p = stage.current?.characterAt;
    return p ? { x: Math.floor(p.x), z: Math.floor(p.z) } : made.land.spawn;
  };

  const walkTo = useCallback((x: number, z: number) => {
    const st = stage.current;
    if (!st) return;
    // tapped something solid: walk to the nearest free cell around it
    let goal = { x, z };
    if (!grid.has(`${x},${z}`)) {
      let best: { x: number; z: number } | null = null;
      let bd = 1e9;
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        if (!grid.has(`${x + dx},${z + dz}`)) continue;
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = { x: x + dx, z: z + dz }; }
      }
      if (!best) return;
      goal = best;
    }
    const path = findPath(grid, cellOfChar(), goal);
    if (path && path.length > 1) st.walk(path.slice(1));
  }, [grid]); // eslint-disable-line react-hooks/exhaustive-deps

  const input = useMemo<HomeInput>(() => ({
    onTap: (p: Pick) => { if (walking) walkTo(p.x, p.z); },
  }), [walking, walkTo]);

  // put the character at the door when walking starts; hide it when not walking
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    if (!walking) return st.hideCharacter();
    const s = made.land.spawn;
    const c = grid.get(`${s.x},${s.z}`);
    st.placeCharacter(s.x + 0.5, c?.y ?? made.land.plot.y, s.z + 0.5);
  }, [walking, made, grid]);

  // keyboard walking, relative to the camera
  useEffect(() => {
    if (!walking) return;
    const onKey = (e: KeyboardEvent) => {
      const st = stage.current;
      if (!st || st.isWalking || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      const dir = { w: 0, arrowup: 0, d: 1, arrowright: 1, s: 2, arrowdown: 2, a: 3, arrowleft: 3 }[k];
      if (dir === undefined) return;
      e.preventDefault();
      // screen "up" points away from the camera; turn by the camera azimuth
      const ang = st.azimuth + Math.PI + (dir * Math.PI) / 2;
      const fx = Math.sin(ang);
      const fz = Math.cos(ang);
      // the closer grid direction first, then the other one if that cell is blocked
      const ax = { x: Math.sign(fx), z: 0 };
      const az = { x: 0, z: Math.sign(fz) };
      const c = cellOfChar();
      for (const step of Math.abs(fx) > Math.abs(fz) ? [ax, az] : [az, ax]) {
        const path = findPath(grid, c, { x: c.x + step.x, z: c.z + step.z });
        if (path && path.length > 1) return st.walk(path.slice(1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [walking, grid]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="home-view">
      <HomeCanvas
        ref={stage}
        world={made.world}
        land={made.land}
        scene={scene}
        view={walking ? 'follow' : mode === 'land' ? 'land' : 'plot'}
        spin={mode === 'land'}
        input={input}
        character={walking ? character : null}
        ariaLabel={`${ariaLabel} ${BIOMES[design.biome].name} land.`}
      />
      <div className="view-mode" role="group" aria-label="View">
        <button className={`btn small ${mode === 'home' ? '' : 'alt'}`} aria-pressed={mode === 'home'} onClick={() => show('home')}>
          <HouseLine weight="bold" size={18} aria-hidden /> Home
        </button>
        <button className={`btn small ${mode === 'land' ? '' : 'alt'}`} aria-pressed={mode === 'land'} onClick={() => show('land')}>
          <GlobeHemisphereWest weight="bold" size={18} aria-hidden /> Island
        </button>
        <button className={`btn small ${walking ? '' : 'alt'}`} aria-pressed={walking} onClick={() => show('walk')}>
          <Footprints weight="bold" size={18} aria-hidden /> Walk
        </button>
      </div>
      {walking && <p className="walk-hint small">Tap where to go. On a keyboard: WASD or arrow keys.</p>}
    </div>
  );
});
