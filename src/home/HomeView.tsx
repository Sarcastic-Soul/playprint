// A finished home: the house and its yard, the whole island, or a peek inside
// with the roof off. Drag to turn, pinch or scroll to zoom.
// Used on the result page, the example, shared links and the gallery.
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Armchair, GlobeHemisphereWest, HouseLine } from '@phosphor-icons/react';
import type { PortraitParams } from '../engine/profile';
import { BIOMES } from './biomes';
import { makeCtx, toScene } from './design';
import { HomeCanvas } from './HomeCanvas';
import type { HomeStage } from './HomeStage';
import { generateLand } from './land';
import type { HomeDesign } from './types';
import './home.css';

export interface HomeViewHandle {
  toPNG(): string | null;
}

export type HomeViewMode = 'home' | 'land' | 'inside';

export const HomeView = forwardRef<HomeViewHandle, {
  params: PortraitParams;
  seed: string;
  design: HomeDesign;
  ariaLabel: string;
  /** Which view to open on. */
  start?: HomeViewMode;
  /** Smaller buttons, for the gallery grid. */
  compact?: boolean;
}>(function HomeView({ params, seed, design, ariaLabel, start = 'home', compact = false }, ref) {
  const stage = useRef<HomeStage | null>(null);
  const [mode, setMode] = useState<HomeViewMode>(start);
  const made = useMemo(() => generateLand(params, design.biome, seed), [params, design.biome, seed]);
  const scene = useMemo(() => toScene(makeCtx(made.land, design)), [made, design]);

  useImperativeHandle(ref, () => ({ toPNG: () => stage.current?.toPNG() ?? null }), []);

  const show = (m: HomeViewMode) => {
    if (m !== 'land') stage.current?.faceFront();
    setMode(m);
  };

  const MODES: { id: HomeViewMode; label: string; Icon: typeof HouseLine }[] = [
    { id: 'home', label: 'Home', Icon: HouseLine },
    { id: 'land', label: 'Island', Icon: GlobeHemisphereWest },
    { id: 'inside', label: 'Inside', Icon: Armchair },
  ];

  return (
    <div className={`home-view ${compact ? 'compact' : ''}`}>
      <HomeCanvas
        ref={stage}
        world={made.world}
        land={made.land}
        scene={scene}
        view={mode === 'land' ? 'land' : mode === 'inside' ? 'inside' : 'plot'}
        spin={mode === 'land'}
        ariaLabel={`${ariaLabel} ${BIOMES[design.biome].name} land.`}
      />
      <div className="view-mode" role="group" aria-label="View">
        {MODES.map(({ id, label, Icon }) => (
          <button key={id} className={`btn small ${mode === id ? '' : 'alt'}`} aria-pressed={mode === id} onClick={() => show(id)}>
            <Icon weight="bold" size={18} aria-hidden /> {label}
          </button>
        ))}
      </div>
    </div>
  );
});
