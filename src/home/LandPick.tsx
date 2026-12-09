// After the games: the 3 lands that suit how you played. Pick one to build on.
import { useMemo, useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import type { PortraitParams } from '../engine/profile';
import { BIOMES, suggestBiomes } from './biomes';
import { HomeCanvas } from './HomeCanvas';
import { generateLand } from './land';
import type { BiomeId } from './types';
import './home.css';

export function LandPick({ params, seed, onPick }: { params: PortraitParams; seed: string; onPick: (b: BiomeId) => void }) {
  const offers = useMemo(() => suggestBiomes(params), [params]);
  const [pick, setPick] = useState<BiomeId>(offers[0].id);
  const made = useMemo(() => generateLand(params, pick, seed), [params, pick, seed]);
  const chosen = offers.find((o) => o.id === pick)!;

  return (
    <main className="app land-pick">
      <div className="land-view">
        <HomeCanvas world={made.world} land={made.land} scene={null} view="land" spin ariaLabel={`The ${BIOMES[pick].name} land. ${chosen.why}`} />
        <p className="built-line display">{BIOMES[pick].name}</p>
      </div>
      <section className="land-panel">
        <header className="screen-head">
          <span className="kicker">Your land</span>
          <h1 className="display">Your play found 3 places to live.</h1>
          <p className="small soft">Each one fits how you played. Pick the one you want to build your home on.</p>
        </header>
        <div className="offers" role="radiogroup" aria-label="Lands">
          {offers.map((o, i) => (
            <button key={o.id} role="radio" aria-checked={pick === o.id} className={`offer ${pick === o.id ? 'on' : ''}`} onClick={() => setPick(o.id)}>
              <span className="tag">{i === 0 ? 'Best fit' : `Also fits`}</span>
              <strong className="display">{BIOMES[o.id].name}</strong>
              <span className="small">{o.why}</span>
            </button>
          ))}
        </div>
        <div className="sticky-foot">
          <button className="btn" onClick={() => onPick(pick)}>
            Build here <ArrowRight weight="bold" size={22} aria-hidden />
          </button>
        </div>
      </section>
    </main>
  );
}
