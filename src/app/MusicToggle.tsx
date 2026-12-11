// The background music switch (the main sound switch silences music too).
import { useEffect, useState } from 'react';
import { MusicNotes, MusicNotesMinus } from '@phosphor-icons/react';
import { isMusicOn, onMusic, setMusicOn } from '../lib/music';

export function MusicToggle({ className = 'sound-btn' }: { className?: string }) {
  const [on, set] = useState(isMusicOn);
  useEffect(() => onMusic(set), []);
  const Icon = on ? MusicNotes : MusicNotesMinus;
  return (
    <button type="button" className={className} aria-pressed={on} aria-label="Music" title={on ? 'Music is on' : 'Music is off'} onClick={() => setMusicOn(!on)}>
      <Icon weight="bold" size={20} aria-hidden />
    </button>
  );
}
