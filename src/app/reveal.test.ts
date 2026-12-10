import { describe, expect, it } from 'vitest';
import { scoreRun } from '../engine';
import { EXAMPLE_RUN } from './example';
import { revealLines, revealSummary } from './reveal';
import { SAMPLES } from './samples';

describe('reveal lines', () => {
  it('put the example run\'s words side by side', () => {
    const lines = revealLines(scoreRun(EXAMPLE_RUN).sayVsPlay);
    expect(lines.map((l) => l.game)).toEqual([0, 1, 2, 3]);
    expect(lines[0]).toMatchObject({ title: 'Pump It', line: 'You said careful. Your balloons say bold.', match: false });
    expect(lines[1].line).toBe('You said careful. Your fruit bowl agrees.');
    expect(revealSummary(lines)).toMatch(/^1 of 4 keepsakes/);
  });

  it('read as plain sentences for every sample', () => {
    for (const s of SAMPLES) {
      for (const l of revealLines(scoreRun(s.run).sayVsPlay)) {
        expect(l.line).toMatch(/^You said [a-z ]+\. Your [a-z ]+ (agrees?|says? [a-z ]+)\.$/);
      }
    }
  });

  it('speak about "them" on example and sample homes', () => {
    const lines = revealLines(scoreRun(SAMPLES[2].run).sayVsPlay, 'they');
    for (const l of lines) expect(l.line).toMatch(/^They said [a-z ]+\. Their [a-z ]+ (agrees?|says? [a-z ]+)\.$/);
    expect(lines.some((l) => / they /.test(l.line) || /you/.test(l.line))).toBe(lines.some((l) => / they /.test(l.line)));
    expect(revealSummary(lines, 'they')).not.toMatch(/\byou\b/);
  });

  it('skip games with no result', () => {
    const svp = scoreRun(EXAMPLE_RUN).sayVsPlay.map((s, i) => (i === 2 ? null : s));
    expect(revealLines(svp).map((l) => l.game)).toEqual([0, 1, 3]);
  });
});
