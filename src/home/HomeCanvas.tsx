// React wrapper for HomeStage: makes the stage once, keeps land, scene, view
// and input in sync with props, and exposes the stage through a ref.
import { forwardRef, useEffect, useRef, type CSSProperties } from 'react';
import type { Role } from '../pixel/palette';
import type { World } from '../world/generate';
import { BIOMES } from './biomes';
import { HomeStage, type BuiltScene, type CharacterPart, type HomeInput, type View } from './HomeStage';
import type { Land } from './types';

export interface HomeCanvasProps {
  world: World;
  land: Land;
  scene: BuiltScene | null;
  view: View;
  input?: HomeInput;
  selected?: string | null;
  character?: CharacterPart[] | null;
  ariaLabel: string;
  className?: string;
  style?: CSSProperties;
  /** Turn slowly on its own (result page). */
  spin?: boolean;
}

export const HomeCanvas = forwardRef<HomeStage | null, HomeCanvasProps>(function HomeCanvas(p, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HomeStage | null>(null);
  // Hand the stage to the parent once it exists (an imperative handle would run before the effect).
  const setRef = (v: HomeStage | null) => {
    if (typeof ref === 'function') ref(v);
    else if (ref) ref.current = v;
  };

  useEffect(() => {
    // A fresh canvas per mount: a canvas whose WebGL context was disposed cannot get a new one.
    const cv = document.createElement('canvas');
    cv.className = 'pixel';
    hostRef.current!.appendChild(cv);
    const st = new HomeStage(cv, { px: 3, animateIn: true, elevation: 0.55, pad: 1.04 });
    stageRef.current = st;
    setRef(st);
    if (import.meta.env.DEV) (window as unknown as { __home?: HomeStage }).__home = st;
    return () => {
      st.dispose();
      cv.remove();
      stageRef.current = null;
      setRef(null);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const st = () => stageRef.current;

  useEffect(() => {
    const s = st();
    if (!s) return;
    const b = BIOMES[p.land.biome];
    s.setPaletteSource(b.cool as Record<Role, string>, b.warm as Record<Role, string>);
    s.setLand(p.world, p.land);
  }, [p.world, p.land]);

  useEffect(() => {
    if (p.scene) st()?.setBuilt(p.scene);
  }, [p.scene]);

  useEffect(() => {
    st()?.setView(p.view);
  }, [p.view]);

  useEffect(() => {
    st()?.setInput(p.input ?? {});
  }, [p.input]);

  useEffect(() => {
    st()?.select(p.selected ?? null);
  }, [p.selected]);

  useEffect(() => {
    if (p.character) st()?.setCharacter(p.character);
  }, [p.character]);

  useEffect(() => {
    st()?.setSpin(!!p.spin);
  }, [p.spin]);

  return <div ref={hostRef} className={`home-canvas ${p.className ?? ''}`} style={p.style} role="img" aria-label={p.ariaLabel} />;
});
