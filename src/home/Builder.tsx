// The home builder: pick a house kit and colors, then place things outside
// and furniture inside. The 3D view is the canvas; the panel holds the tabs,
// the catalog and the tools for the selected item.
import { sfx } from '../lib/sound';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setTrack } from '../lib/music';
import { MusicToggle } from '../app/MusicToggle';
import { ArrowArcLeft, ArrowClockwise, ArrowRight, Check, House, Couch, Tree, Trash, MagicWand, MagnifyingGlassPlus, Sparkle, MagnifyingGlassMinus } from '@phosphor-icons/react';
import { hasBackend } from '../lib/hasBackend';
import { applySuggestion, housePatch } from './aiPlace';
import type { Role } from '../pixel/palette';
import type { World } from '../world/generate';
import { BIOMES } from './biomes';
import { canPlace, cellsOf, findSpot, groundAt, itemAt, makeCtx, toInterior, toScene, type Where } from './design';
import { HomeCanvas } from './HomeCanvas';
import type { HomeInput, HomeStage, Pick } from './HomeStage';
import { FURNITURE, HOUSE_KITS, PROPS, itemById } from './models';
import { LIMITS, PICKABLE, type HomeDesign, type HouseKitId, type ItemModel, type Land, type PlacedItem } from './types';
import { Thumb } from './Thumb';
import './home.css';

type Tab = 'house' | 'outside' | 'inside';
interface Sel { where: Where; i: number }

const TABS: { id: Tab; label: string; Icon: typeof House }[] = [
  { id: 'house', label: 'House', Icon: House },
  { id: 'outside', label: 'Outside', Icon: Tree },
  { id: 'inside', label: 'Inside', Icon: Couch },
];

const SLOT_LABEL = { wall: 'Walls', roof: 'Roof', trim: 'Trim' } as const;

const AI_HINT: Record<Tab, string> = {
  house: 'A sunny beach hut with a sea blue roof',
  outside: 'A small garden with a bench and lamps',
  inside: 'A cozy reading corner with lots of plants',
};

export function Builder({ land, world, design, earned = [], onChange, onDone }: {
  land: Land;
  world: World;
  design: HomeDesign;
  /** Keepsake ids this play earned (one per game). */
  earned?: string[];
  onChange: (d: HomeDesign) => void;
  onDone: () => void;
}) {
  const [tab, setTab] = useState<Tab>('house');
  const [sel, setSel] = useState<Sel | null>(null);
  const [note, setNote] = useState('');
  const history = useRef<HomeDesign[]>([]);
  const stage = useRef<HomeStage | null>(null);

  const ctx = useMemo(() => makeCtx(land, design), [land, design]);
  const scene = useMemo(() => toScene(ctx), [ctx]);
  const where: Where = tab === 'inside' ? 'inside' : 'outside';
  const colors = useMemo(() => {
    const b = BIOMES[land.biome];
    return b.warm as Record<Role, string>;
  }, [land.biome]);

  const commit = useCallback((d: HomeDesign) => {
    history.current.push(design);
    if (history.current.length > 50) history.current.shift();
    onChange(d);
  }, [design, onChange]);

  const undo = () => {
    const prev = history.current.pop();
    if (prev) {
      setSel(null);
      onChange(prev);
    }
  };

  const list = (d: HomeDesign, w: Where) => (w === 'outside' ? d.outside : d.inside);
  const withList = (w: Where, items: PlacedItem[]): HomeDesign => ({ ...design, [w]: items });

  const selected = sel ? list(design, sel.where)[sel.i] : undefined;
  const selModel = selected ? itemById(selected.id) : undefined;
  const selKey = sel ? `${sel.where}:${sel.i}` : null;

  // ---- actions
  const add = (m: ItemModel) => {
    const w: Where = m.kind === 'prop' ? 'outside' : 'inside';
    const cur = list(design, w);
    if (cur.length < LIMITS[w]) sfx.place();
    if (cur.length >= LIMITS[w]) return setNote(`That is the most ${w === 'outside' ? 'outdoor things' : 'furniture'} one home can hold.`);
    const near = w === 'outside'
      ? { x: ctx.hx + Math.floor(ctx.house.cw / 2), z: ctx.hz + ctx.house.cd + 1 }
      : { x: Math.floor(ctx.house.interior.w / 2), z: Math.floor(ctx.house.interior.d / 2) };
    const spot = findSpot(ctx, w, m, 0, near);
    if (!spot) return setNote('No free space for that one. Try moving or removing something.');
    const p: PlacedItem = { id: m.id, x: spot.x, z: spot.z, r: 0 };
    commit(withList(w, [...cur, p]));
    setSel({ where: w, i: cur.length });
    setNote('');
  };

  const moveSel = (x: number, z: number): boolean => {
    if (!sel || !selected || !selModel) return false;
    const pos = sel.where === 'inside' ? toInterior(ctx, x, z) : { x, z };
    if (!canPlace(ctx, sel.where, selModel, pos.x, pos.z, selected.r, sel.i)) return false;
    const items = list(design, sel.where).slice();
    items[sel.i] = { ...selected, x: pos.x, z: pos.z };
    commit(withList(sel.where, items));
    return true;
  };

  const turnSel = () => {
    if (!sel || !selected || !selModel) return;
    const r = ((selected.r + 1) % 4) as PlacedItem['r'];
    let pos: { x: number; z: number } | null = { x: selected.x, z: selected.z };
    if (!canPlace(ctx, sel.where, selModel, pos.x, pos.z, r, sel.i)) pos = findSpot(ctx, sel.where, selModel, r, pos, sel.i);
    if (!pos) return setNote('No room to turn it here.');
    const items = list(design, sel.where).slice();
    items[sel.i] = { ...selected, r, x: pos.x, z: pos.z };
    commit(withList(sel.where, items));
  };

  const colorSel = (c: Role) => {
    if (!sel || !selected) return;
    const items = list(design, sel.where).slice();
    items[sel.i] = { ...selected, c };
    commit(withList(sel.where, items));
  };

  const removeSel = () => {
    if (!sel) return;
    commit(withList(sel.where, list(design, sel.where).filter((_, i) => i !== sel.i)));
    setSel(null);
  };

  // ---- canvas input
  const input = useMemo<HomeInput>(() => ({
    onTap: (p: Pick) => {
      const hit = itemAt(ctx, where, p.x, p.z);
      if (hit >= 0) {
        setSel(sel && sel.where === where && sel.i === hit ? null : { where, i: hit });
        return;
      }
      if (sel && sel.where === where) {
        if (!moveSel(p.x, p.z)) setNote('That spot is taken or not flat.');
        else setNote('');
        return;
      }
      setSel(null);
    },
    canDrag: (p: Pick) => {
      const hit = itemAt(ctx, where, p.x, p.z);
      if (hit < 0) return false;
      setSel({ where, i: hit });
      return true;
    },
    onDragMove: (p: Pick) => {
      if (!stage.current || !sel || !selModel || !selected) return;
      const pos = sel.where === 'inside' ? toInterior(ctx, p.x, p.z) : { x: p.x, z: p.z };
      const ok = canPlace(ctx, sel.where, selModel, pos.x, pos.z, selected.r, sel.i);
      const cells = cellsOf(ctx, sel.where, selModel, pos.x, pos.z, selected.r).map((c) => ({
        ...c,
        y: sel.where === 'inside' ? scene.house.floorY : groundAt(land, c.x, c.z),
      }));
      stage.current.highlight(cells, ok);
    },
    onDragEnd: (p: Pick) => {
      stage.current?.highlight([], true);
      if (!moveSel(p.x, p.z)) setNote('That spot is taken or not flat.');
      else setNote('');
    },
  }), [ctx, where, sel, selModel, selected, scene, land]); // eslint-disable-line react-hooks/exhaustive-deps

  // show where the selected item stands
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    if (!sel || !selModel || !selected) return st.highlight([], true);
    const cells = cellsOf(ctx, sel.where, selModel, selected.x, selected.z, selected.r).map((c) => ({
      ...c,
      y: sel.where === 'inside' ? scene.house.floorY : groundAt(land, c.x, c.z),
    }));
    st.highlight(cells, true);
  }, [sel, selModel, selected, ctx, scene, land]);

  // keyboard: R turn, Delete remove, Escape deselect, Ctrl+Z undo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if (!sel) return;
      if (e.key === 'r' || e.key === 'R') turnSel();
      else if (e.key === 'Delete' || e.key === 'Backspace') removeSel();
      else if (e.key === 'Escape') setSel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const switchTab = (t: Tab) => {
    setTab(t);
    setSel(null);
    setNote('');
  };

  const setHouse = (patch: Partial<HomeDesign['house']>) => {
    const next: HomeDesign = { ...design, house: { ...design.house, ...patch } };
    // a different kit changes the room: keep only furniture that still fits
    if (patch.kit && patch.kit !== design.house.kit) {
      const c2 = makeCtx(land, { ...next, inside: [] });
      const kept: PlacedItem[] = [];
      for (const p of design.inside) {
        const m = itemById(p.id);
        if (!m) continue;
        const c3 = { ...c2, design: { ...c2.design, inside: kept } };
        const spot = canPlace(c3, 'inside', m, p.x, p.z, p.r) ? { x: p.x, z: p.z } : findSpot(c3, 'inside', m, p.r, { x: p.x, z: p.z });
        if (spot) kept.push({ ...p, ...spot });
      }
      const c4 = makeCtx(land, { ...next, inside: kept, outside: [] });
      const keptOut: PlacedItem[] = [];
      for (const p of design.outside) {
        const m = itemById(p.id);
        if (m && canPlace({ ...c4, design: { ...c4.design, outside: keptOut } }, 'outside', m, p.x, p.z, p.r)) keptOut.push(p);
      }
      next.inside = kept;
      next.outside = keptOut;
    }
    commit(next);
  };

  // ---- "describe it": Amazon Bedrock suggests catalog things, our rules place them
  const [aiText, setAiText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const askAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = aiText.trim();
    if (!prompt || aiBusy) return;
    setAiBusy(true);
    setNote('');
    try {
      const { designRoom } = await import('../lib/backend');
      const res = await designRoom(prompt, land.biome, tab);
      if ('error' in res) return setNote(`${res.error}.`);
      if (tab === 'house') {
        const patch = housePatch(res.design);
        if (!patch) return setNote('Could not come up with a house for that. Try other words.');
        setHouse(patch);
        return setNote('Here is an idea. Change anything you like, or undo it.');
      }
      const out = applySuggestion(land, design, tab, res.design);
      if (!out.placed) return setNote('Could not fit those things. Try other words.');
      setSel(null);
      commit(out.design);
      setNote(`Placed ${out.placed} things${out.skipped.length ? ` (no room for ${out.skipped.join(', ')})` : ''}. Move anything you like, or undo it.`);
    } finally {
      setAiBusy(false);
    }
  };

  const biome = land.biome;
  useEffect(() => { setTrack('build'); return () => setTrack(null); }, []);
  const props = useMemo(() => [...PROPS].sort((a, b) => fit(b, biome) - fit(a, biome)), [biome]);

  return (
    <main className="app builder">
      <div className="builder-view">
        <HomeCanvas
          ref={stage}
          world={world}
          land={land}
          scene={scene}
          view={tab === 'inside' ? 'inside' : 'plot'}
          input={input}
          selected={selKey}
          ariaLabel={`Your home on the ${BIOMES[biome].name} land. Drag to turn the view, tap a thing to pick it, then tap or drag to move it.`}
        />
        <div className="view-tools">
          <button className="round-btn" onClick={() => stage.current?.zoomBy(1.25)} aria-label="Zoom in"><MagnifyingGlassPlus weight="bold" size={20} /></button>
          <button className="round-btn" onClick={() => stage.current?.zoomBy(0.8)} aria-label="Zoom out"><MagnifyingGlassMinus weight="bold" size={20} /></button>
          <button className="round-btn" onClick={undo} disabled={!history.current.length} aria-label="Undo"><ArrowArcLeft weight="bold" size={20} /></button>
          <MusicToggle className="round-btn" />
        </div>
        {sel && selModel && (
          <div className="sel-bar panel" role="group" aria-label={`${selModel.name} tools`}>
            <strong className="display">{selModel.name}</strong>
            <button className="btn alt small" onClick={turnSel}><ArrowClockwise weight="bold" size={18} aria-hidden /> Turn</button>
            {usesAccent(selModel) && (
              <div className="swatches" role="radiogroup" aria-label="Color">
                {PICKABLE.map((c) => (
                  <button key={c} role="radio" aria-checked={(selected?.c ?? selModel.accent) === c} aria-label={c} className="swatch" style={{ background: colors[c] }} onClick={() => colorSel(c)} />
                ))}
              </div>
            )}
            <button className="btn alt small" onClick={removeSel}><Trash weight="bold" size={18} aria-hidden /> Remove</button>
            <button className="btn small" onClick={() => setSel(null)}><Check weight="bold" size={18} aria-hidden /> Done</button>
          </div>
        )}
      </div>

      <section className="builder-panel">
        <nav className="tabs" role="tablist" aria-label="Build steps">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => switchTab(id)}>
              <Icon weight={tab === id ? 'fill' : 'bold'} size={20} aria-hidden /> {label}
            </button>
          ))}
        </nav>

        <div className="tab-body" role="tabpanel">
          {hasBackend() && (
            <form className="ai-ask" onSubmit={askAi}>
              <label htmlFor="ai-text" className="tag"><MagicWand weight="bold" size={14} aria-hidden /> Describe it</label>
              <div className="ai-row">
                <input id="ai-text" value={aiText} maxLength={200} placeholder={AI_HINT[tab]} onChange={(e) => setAiText(e.target.value)} disabled={aiBusy} />
                <button className="btn small" type="submit" disabled={aiBusy || !aiText.trim()}>{aiBusy ? 'Thinking' : 'Suggest'}</button>
              </div>
              <p className="small soft">Ideas from Amazon Bedrock, using only things from this catalog. {tab === 'house' ? 'It picks the house and colors.' : `It replaces what is ${tab} now.`}</p>
            </form>
          )}
          {tab === 'house' && note && <p className="note small" role="status">{note}</p>}
          {tab === 'house' && (
            <>
              <p className="tab-hint small soft">Pick a house, then its colors. You can change these any time.</p>
              <div className="kits" role="radiogroup" aria-label="House">
                {HOUSE_KITS.map((k) => (
                  <button key={k.id} role="radio" aria-checked={design.house.kit === k.id} className={`kit ${design.house.kit === k.id ? 'on' : ''}`} onClick={() => setHouse({ kit: k.id as HouseKitId })}>
                    <strong>{k.name}</strong>
                    <span className="small soft">{k.blurb}</span>
                  </button>
                ))}
              </div>
              {(['wall', 'roof', 'trim'] as const).map((slot) => (
                <div key={slot} className="color-row">
                  <span className="tag">{SLOT_LABEL[slot]}</span>
                  <div className="swatches" role="radiogroup" aria-label={`${SLOT_LABEL[slot]} color`}>
                    {PICKABLE.map((c) => (
                      <button key={c} role="radio" aria-checked={design.house[slot] === c} aria-label={c} className="swatch" style={{ background: colors[c] }} onClick={() => setHouse({ [slot]: c })} />
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}

          {tab !== 'house' && (
            <>
              <p className="tab-hint small soft">
                {tab === 'outside' ? 'Tap something to add it near your door.' : 'Tap furniture to add it to your room.'} Tap a placed thing to pick it, then tap a free spot or drag it to move it.
              </p>
              {note && <p className="note small" role="status">{note}</p>}
              {tab === 'outside' && earned.length > 0 && (
                <div className="keeps">
                  <span className="tag"><Sparkle weight="fill" size={14} aria-hidden /> From your play</span>
                  <p className="small soft">One keepsake per game, shaped by how you played. Visitors see what each one says about you.</p>
                  <div className="catalog">
                    {earned.map((id) => {
                      const m = itemById(id);
                      if (!m) return null;
                      const at = design.outside.findIndex((p) => p.id === id);
                      return (
                        <button key={id} className={`cat-item ${at >= 0 ? 'placed' : ''}`} onClick={() => (at >= 0 ? (setSel({ where: 'outside', i: at }), setNote('')) : add(m))}>
                          <Thumb model={m} biome={biome} />
                          <span>{m.name}</span>
                          <span className="small soft">{at >= 0 ? 'In your yard' : 'Put back'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="catalog">
                {(tab === 'outside' ? props : FURNITURE).map((m) => (
                  <button key={m.id} className="cat-item" onClick={() => add(m)}>
                    <Thumb model={m} biome={biome} />
                    <span>{m.name}</span>
                  </button>
                ))}
              </div>
              <p className="small soft">{list(design, where).length} of {LIMITS[where]} used.</p>
            </>
          )}
        </div>

        <div className="builder-foot">
          <button className="btn" onClick={onDone}>Finish my home <ArrowRight weight="bold" size={22} aria-hidden /></button>
        </div>
      </section>
    </main>
  );
}

const usesAccent = (m: ItemModel) => m.voxels.some((v) => v.role === 'accent');
const fit = (m: ItemModel, b: string) => (m.biomes?.length ? (m.biomes.includes(b as never) ? 2 : 0) : 1);
