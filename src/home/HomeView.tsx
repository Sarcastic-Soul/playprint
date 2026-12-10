// A finished home: the house and its yard, the whole island, or a peek inside
// with the roof off. Drag to turn, pinch or scroll to zoom.
// Used on the result page, the example, shared links and the gallery.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Armchair, GlobeHemisphereWest, HouseLine } from '@phosphor-icons/react';
import type { PortraitParams } from '../engine/profile';
import { BIOMES } from './biomes';
import { makeCtx, toScene, withStamps } from './design';
import { HomeCanvas } from './HomeCanvas';
import type { HomeStage } from './HomeStage';
import { generateLand } from './land';
import { isKeepsake, isStampItem, itemById, type StampKind } from './models';
import type { HomeDesign } from './types';
import './home.css';

export interface HomeViewHandle {
  toPNG(): string | null;
}

export type HomeViewMode = 'home' | 'land' | 'inside';

const GAMES = ['pump', 'bomb', 'split', 'lock'];
const REVEAL_ZOOM = 1.3;
/** Game index (0 to 3) of a keepsake id like ks-pump-2. */
const gameOf = (id: string) => GAMES.indexOf(id.split('-')[1]);

export const HomeView = forwardRef<HomeViewHandle, {
  params: PortraitParams;
  seed: string;
  design: HomeDesign;
  ariaLabel: string;
  /** Which view to open on. */
  start?: HomeViewMode;
  /** Smaller buttons, for the gallery grid. */
  compact?: boolean;
  /** Tag text for an item id, e.g. what a keepsake says about the play. Falls back to the item name. */
  itemLabel?: (id: string) => string | undefined;
  /** Show the Home / Island / Inside buttons (off for a hero picture). */
  controls?: boolean;
  /**
   * The keepsake reveal: show only the keepsakes of games before this index
   * (0 to 4) and lift the newest one. Undefined shows everything as usual.
   */
  reveal?: number;
  /** Point at the newest keepsake during the reveal (off while a visitor is still guessing). */
  revealFocus?: boolean;
  /** Visitor stamps to draw by the door (live counts; never part of the saved design). */
  stamps?: Partial<Record<StampKind, number>> | null;
}>(function HomeView({ params, seed, design: full, ariaLabel, start = 'home', compact = false, itemLabel, controls = true, reveal, revealFocus = true, stamps }, ref) {
  const stage = useRef<HomeStage | null>(null);
  const [mode, setMode] = useState<HomeViewMode>(start);
  const revealing = reveal !== undefined;
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const made = useMemo(() => generateLand(params, full.biome, seed), [params, full.biome, seed]);
  const design = useMemo(
    () => withStamps(made.land, revealing ? { ...full, outside: full.outside.filter((p) => !isKeepsake(p.id) || gameOf(p.id) < reveal) } : full, stamps),
    [made, full, revealing, reveal, stamps],
  );
  const scene = useMemo(() => toScene(makeCtx(made.land, design)), [made, design]);
  // during the reveal: face the yard and lift the keepsake that just arrived
  // and come in a little closer while it runs
  // (not on the intro card, so the whole island shows first)
  const zoomed = revealing && reveal > 0;
  useEffect(() => {
    if (!zoomed) return;
    stage.current?.zoomBy(REVEAL_ZOOM);
    return () => stage.current?.zoomBy(1 / REVEAL_ZOOM);
  }, [zoomed]);
  useEffect(() => {
    if (!revealing) {
      stage.current?.select(null);
      return;
    }
    if (mode !== 'home') setMode('home');
    stage.current?.faceFront();
    const i = revealFocus ? design.outside.findIndex((p) => isKeepsake(p.id) && gameOf(p.id) === reveal - 1) : -1;
    stage.current?.select(i >= 0 ? `outside:${i}` : null);
    setFocusKey(i >= 0 ? `outside:${i}` : null);
  }, [revealing, reveal, scene, revealFocus]); // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({ toPNG: () => stage.current?.toPNG() ?? null }), []);

  // Name tags that follow the camera: every piece of furniture when looking
  // inside; only the keepsakes (what the play says) in the yard view.
  const [tags, setTags] = useState<{ key: string; x: number; y: number }[]>([]);
  const idAt = (key: string) => {
    const [where, i] = key.split(':');
    return (where === 'inside' ? design.inside : design.outside)[Number(i)]?.id ?? '';
  };
  // the visitor stamps share one tag, on the first of them
  const firstStamp = design.outside.findIndex((p) => isStampItem(p.id));
  const stampTotal = stamps ? Object.values(stamps).reduce((a, n) => a + (n ?? 0), 0) : 0;
  const yardTags = mode === 'home' && !compact && (firstStamp >= 0 || design.outside.some((p) => isKeepsake(p.id)));
  useEffect(() => {
    if (mode !== 'inside' && !yardTags) return;
    let raf = 0;
    let last = '';
    const tick = () => {
      // during the reveal only the newest keepsake gets a tag
      const raw = mode === 'inside' ? stage.current?.itemLabels('inside:') : stage.current?.itemLabels('outside:').filter((t) => (revealing ? t.key === focusKey : isKeepsake(idAt(t.key)) || t.key === `outside:${firstStamp}`));
      const next = (raw ?? []).map((t) => ({ ...t, x: Math.round(t.x), y: Math.round(t.y) }));
      const sig = JSON.stringify(next);
      if (sig !== last) {
        last = sig;
        setTags(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setTags([]);
    };
  }, [mode, scene, yardTags, revealing, focusKey, firstStamp]); // eslint-disable-line react-hooks/exhaustive-deps
  // On a narrow view the keepsake tags drop the game name ("said careful,
  // played bold"): the object itself shows which game it is.
  const box = useRef<HTMLDivElement>(null);
  const narrow = () => (box.current?.clientWidth ?? 1000) < 560;
  const tagName = (key: string) => {
    if (isStampItem(idAt(key))) return `${stampTotal} ${stampTotal === 1 ? 'visitor stamp' : 'visitor stamps'}`;
    const full = itemLabel?.(idAt(key)) ?? itemById(idAt(key))?.name ?? '';
    return narrow() && isKeepsake(idAt(key)) && full.includes(': ') ? full.slice(full.indexOf(': ') + 2) : full;
  };
  // Nudge tags up so none overlap (rough box from the name length).
  const placed = useMemo(() => {
    const boxes: { x0: number; x1: number; y: number }[] = [];
    const w = box.current?.clientWidth ?? Infinity;
    return [...tags].sort((a, b) => b.y - a.y).map((t0) => {
      const half = (tagName(t0.key).length * 7 + 14) / 2;
      // keep each tag inside the view
      const t = { ...t0, x: Math.min(Math.max(t0.x, half + 4), w - half - 4) };
      let y = t.y;
      for (let moved = true; moved;) {
        moved = false;
        for (const o of boxes) {
          if (t.x - half < o.x1 && t.x + half > o.x0 && Math.abs(y - o.y) < 20) {
            y = o.y - 20;
            moved = true;
          }
        }
      }
      boxes.push({ x0: t.x - half, x1: t.x + half, y });
      return { ...t, y };
    });
  }, [tags]); // eslint-disable-line react-hooks/exhaustive-deps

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
    <div ref={box} className={`home-view ${compact ? 'compact' : ''}`}>
      <HomeCanvas
        ref={stage}
        world={made.world}
        land={made.land}
        scene={scene}
        view={mode === 'land' ? 'land' : mode === 'inside' ? 'inside' : 'plot'}
        spin={mode === 'land'}
        ariaLabel={`${ariaLabel} ${BIOMES[design.biome].name} land.`}
      />
      {(mode === 'inside' || yardTags) && (
        <ul className="item-tags" aria-label={mode === 'inside' ? 'In this room' : 'Keepsakes from the play'}>
          {placed.map((t) => (
            <li key={t.key} className={`item-tag ${isKeepsake(idAt(t.key)) ? 'keep' : ''} ${isStampItem(idAt(t.key)) ? 'visits' : ''} ${revealing ? 'focus' : ''}`} style={{ left: t.x, top: t.y }}>{revealing ? '' : tagName(t.key)}</li>
          ))}
        </ul>
      )}
      {controls && !revealing && <div className="view-mode" role="group" aria-label="View">
        {MODES.map(({ id, label, Icon }) => (
          <button key={id} className={`btn small ${mode === id ? '' : 'alt'}`} aria-pressed={mode === id} onClick={() => show(id)}>
            <Icon weight="bold" size={18} aria-hidden /> {label}
          </button>
        ))}
      </div>}
    </div>
  );
});
