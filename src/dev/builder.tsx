// Dev preview of the home builder without playing: /?dev=builder
// &p=60,40,70,50,60 sets the portrait params (0..100), &biome=snow skips the land pick.
import { useMemo, useState } from 'react';
import type { PortraitParams } from '../engine/profile';
import { Builder } from '../home/Builder';
import { defaultDesign } from '../home/design';
import { generateLand } from '../home/land';
import { LandPick } from '../home/LandPick';
import { showcaseKeepsakes } from '../home/showcase';
import type { BiomeId, HomeDesign } from '../home/types';
import '../app/app.css';
import '../wide.css';

const q = new URLSearchParams(window.location.search);
const p = (q.get('p') ?? '60,40,70,50,60').split(',').map((v) => Number(v) / 100);
const PARAMS: PortraitParams = { shape: p[0], texture: p[1], warmth: p[2], edge: p[3], motion: p[4] };
const SEED = q.get('seed') ?? 'dev';

export default function BuilderPreview() {
  const [home, setHome] = useState<HomeDesign | null>(() => {
    const b = q.get('biome') as BiomeId | null;
    return b ? defaultDesign(generateLand(PARAMS, b, SEED).land, showcaseKeepsakes(b)) : null;
  });
  const made = useMemo(() => (home ? generateLand(PARAMS, home.biome, SEED) : null), [home?.biome]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!home || !made) return <LandPick params={PARAMS} seed={SEED} onPick={(b) => setHome(defaultDesign(generateLand(PARAMS, b, SEED).land, showcaseKeepsakes(b)))} />;
  return <Builder land={made.land} world={made.world} design={home} earned={showcaseKeepsakes(home.biome)} onChange={setHome} onDone={() => console.log('done', JSON.stringify(home))} />;
}
