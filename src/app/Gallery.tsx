// Gallery (?gallery): every land, house, outside thing and piece of
// furniture in one place. For reviewing the art and recording the demo.
// Each land shows a furnished showcase home built with the real rules.
import { ArrowLeft } from '@phosphor-icons/react';
import { BIOME_IDS, BIOMES } from '../home/biomes';
import { HomeView } from '../home/HomeView';
import { FURNITURE, HOUSE_KITS, PROPS, itemById, keepsakeId, type KeepsakeGame } from '../home/models';
import { LEVEL_WORDS } from '../home/keepsakes';
import { SHOWCASE_PARAMS, SHOWCASE_SEED, showcaseHome } from '../home/showcase';
import { Thumb, houseModel } from '../home/Thumb';
import type { BiomeId, HouseKitId, HouseSpec, ItemModel } from '../home/types';
import '../home/home.css';
import './gallery.css';

const KIT_COLORS: Record<HouseKitId, Omit<HouseSpec, 'kit'>> = {
  cottage: { wall: 'cream', roof: 'clay', trim: 'umber' },
  cabin: { wall: 'honey', roof: 'umber', trim: 'cream' },
  adobe: { wall: 'honey', roof: 'clay', trim: 'umber' },
  stilt: { wall: 'cream', roof: 'sea', trim: 'honey' },
  dome: { wall: 'cream', roof: 'sea', trim: 'umber' },
};

const KEEP_ROWS: { game: KeepsakeGame; title: string; words: string[]; levels: string[] }[] = ([
  ['pump', 'Pump It', LEVEL_WORDS.risk],
  ['bomb', 'Bomb Squad', LEVEL_WORDS.impulse],
  ['split', 'Split the Pot', LEVEL_WORDS.fairness],
  ['lock', 'Stuck Lock', LEVEL_WORDS.persistence],
] as const).map(([game, title, words]) => ({ game, title, words: [...words], levels: [0, 1, 2].map((l) => keepsakeId(game, l as 0 | 1 | 2)) }));

const names = (ids: BiomeId[] | undefined) => (ids?.length ? ids.map((b) => BIOMES[b].name).join(', ') : 'Any land');

function ItemGrid({ items, label }: { items: ItemModel[]; label: string }) {
  return (
    <ul className="gal-items" aria-label={label}>
      {items.map((m) => (
        <li key={m.id} className="gal-item">
          <Thumb model={m} biome={m.biomes?.[0] ?? 'meadow'} size={112} />
          <strong>{m.name}</strong>
          <span className="small soft">{m.walkable ? 'Walk-on' : `${m.cw} x ${m.cd} cells`}{m.biomes?.length ? ` · ${names(m.biomes)}` : ''}</span>
        </li>
      ))}
    </ul>
  );
}

export default function Gallery() {
  return (
    <main className="app gallery">
      <header className="gal-head">
        <a className="link small" href="./"><ArrowLeft weight="bold" size={16} aria-hidden /> Back to Playprint</a>
        <span className="kicker">Gallery</span>
        <h1 className="display">Everything you can build</h1>
        <p className="soft">
          {BIOME_IDS.length} lands, {HOUSE_KITS.length} houses, {PROPS.length} things for outside and {FURNITURE.length} pieces of furniture.
          Your play picks which 3 lands you are offered. Drag a land to turn it.
        </p>
      </header>

      <section aria-labelledby="g-lands">
        <h2 id="g-lands" className="display gal-h2">Lands</h2>
        <ul className="gal-lands">
          {BIOME_IDS.map((b) => {
            const home = showcaseHome(b);
            const kit = HOUSE_KITS.find((k) => k.id === home.house.kit);
            return (
              <li key={b} className="gal-land">
                <div className="gal-land-view">
                  <HomeView compact params={SHOWCASE_PARAMS[b]} seed={SHOWCASE_SEED} design={home} ariaLabel={`${BIOMES[b].name} with a ${kit?.name ?? ''}.`} />
                </div>
                <div className="gal-land-text">
                  <strong className="display">{BIOMES[b].name}</strong>
                  <span className="small soft">{BIOMES[b].blurb}</span>
                  <span className="small">Starts with: {kit?.name}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="g-keeps">
        <h2 id="g-keeps" className="display gal-h2">Keepsakes</h2>
        <p className="small soft gal-note">Earned, not picked. Each game leaves one in your yard, and how you played decides which one. Visitors see a tag like "Pump It: said careful, played bold".</p>
        <ul className="gal-keeps">
          {KEEP_ROWS.map((row) => (
            <li key={row.game} className="gal-keep-row">
              <strong className="display">{row.title}</strong>
              <ul className="gal-items" aria-label={`${row.title} keepsakes`}>
                {row.levels.map((id, l) => {
                  const m = itemById(id)!;
                  return (
                    <li key={id} className="gal-item">
                      <Thumb model={m} biome="meadow" size={112} />
                      <span className="small">{row.words[l]}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="g-houses">
        <h2 id="g-houses" className="display gal-h2">Houses</h2>
        <p className="small soft gal-note">Each one comes in any wall, roof and trim color from the palette.</p>
        <ul className="gal-houses">
          {HOUSE_KITS.map((k) => (
            <li key={k.id} className="gal-item">
              <Thumb model={houseModel({ kit: k.id, ...KIT_COLORS[k.id] })} biome={k.biomes[0]} size={200} />
              <strong>{k.name}</strong>
              <span className="small soft">{k.blurb}</span>
              <span className="small">Suits: {names(k.biomes)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="g-out">
        <h2 id="g-out" className="display gal-h2">Outside</h2>
        <ItemGrid items={PROPS} label="Things for outside" />
      </section>

      <section aria-labelledby="g-in">
        <h2 id="g-in" className="display gal-h2">Inside</h2>
        <ItemGrid items={FURNITURE} label="Furniture" />
      </section>
    </main>
  );
}
