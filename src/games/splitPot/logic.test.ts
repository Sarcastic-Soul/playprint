import { describe, expect, it } from 'vitest';
import { coinLayout, keyAction, reactText, replyText, stepOffer } from './logic';

describe('coinLayout', () => {
  it('always returns 10 coins', () => {
    expect(coinLayout({ kind: 'pile' })).toHaveLength(10);
    expect(coinLayout({ kind: 'split', pip: 4 })).toHaveLength(10);
    expect(coinLayout({ kind: 'gone' })).toHaveLength(10);
  });

  it('puts `pip` coins on the right side and the rest on the left', () => {
    for (let pip = 0; pip <= 10; pip++) {
      const spots = coinLayout({ kind: 'split', pip });
      expect(spots.filter((s) => s.x > 0)).toHaveLength(pip);
      expect(spots.filter((s) => s.x < 0)).toHaveLength(10 - pip);
    }
  });

  it('never stacks two coins in the same place', () => {
    for (const layout of [{ kind: 'pile' as const }, { kind: 'split' as const, pip: 3 }, { kind: 'split' as const, pip: 10 }]) {
      const keys = coinLayout(layout).map((s) => `${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z.toFixed(2)}`);
      expect(new Set(keys).size).toBe(10);
    }
  });

  it('hides every coin when they are gone', () => {
    expect(coinLayout({ kind: 'gone' }).every((s) => s.s === 0)).toBe(true);
    expect(coinLayout({ kind: 'pile' }).every((s) => s.s === 1)).toBe(true);
  });

  it('keeps a coin on its side when the split moves by one', () => {
    const a = coinLayout({ kind: 'split', pip: 3 });
    const b = coinLayout({ kind: 'split', pip: 4 });
    expect(a.filter((s, i) => s.x < 0 && b[i].x < 0)).toHaveLength(6);
  });
});

describe('stepOffer', () => {
  it('starts from nothing without a default offer', () => {
    expect(stepOffer(null, 1)).toBe(0);
    expect(stepOffer(null, -1)).toBe(10);
  });
  it('clamps to 0..10', () => {
    expect(stepOffer(10, 1)).toBe(10);
    expect(stepOffer(0, -1)).toBe(0);
    expect(stepOffer(4, 1)).toBe(5);
  });
});

describe('keyAction', () => {
  it('starts on Enter or Space', () => {
    expect(keyAction('Enter', 'intro', null)).toEqual({ type: 'start' });
    expect(keyAction(' ', 'intro', null)).toEqual({ type: 'start' });
    expect(keyAction('a', 'intro', null)).toBeNull();
  });
  it('only confirms once an offer is chosen', () => {
    expect(keyAction('Enter', 'offer', null)).toBeNull();
    expect(keyAction('Enter', 'offer', 3)).toEqual({ type: 'confirm' });
  });
  it('arrows and digits set the offer', () => {
    expect(keyAction('ArrowRight', 'offer', 3)).toEqual({ type: 'set', offer: 4 });
    expect(keyAction('ArrowDown', 'offer', 3)).toEqual({ type: 'set', offer: 2 });
    expect(keyAction('7', 'offer', null)).toEqual({ type: 'set', offer: 7 });
    expect(keyAction('End', 'offer', 3)).toEqual({ type: 'set', offer: 10 });
  });
  it('A and R answer an offer, in either case', () => {
    expect(keyAction('A', 'ask2', null)).toEqual({ type: 'respond', accept: true });
    expect(keyAction('r', 'ask3', null)).toEqual({ type: 'respond', accept: false });
    expect(keyAction('a', 'offer', 2)).toBeNull();
    expect(keyAction('a', 'react2', null)).toBeNull();
  });
});

describe('texts', () => {
  it('match the brief', () => {
    expect(replyText(4, true)).toBe('Pip accepts. You keep 6, Pip gets 4.');
    expect(replyText(0, false)).toBe('Pip rejects. Nobody gets coins this round.');
    expect(reactText(3, true)).toBe('You accept. You get 3, Pip keeps 7.');
  });
});
