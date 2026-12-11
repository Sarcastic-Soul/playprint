// The music and sound switches, pinned to a corner on every page like a game's
// settings. Each one is separate and remembered in this browser.
import { useEffect, useState } from 'react';
import { MusicNotes, MusicNotesMinus, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { isMusicOn, onMusic, setMusicOn, tapStartedMusic } from '../lib/music';
import { isMuted, onMuted, setMuted } from '../lib/sound';

export function AudioDock({ music = true }: { music?: boolean }) {
  const [musicOn, setMusic] = useState(isMusicOn);
  const [muted, setMute] = useState(isMuted);
  useEffect(() => onMusic(setMusic), []);
  useEffect(() => onMuted(setMute), []);
  const Note = musicOn ? MusicNotes : MusicNotesMinus;
  const Speaker = muted ? SpeakerSlash : SpeakerHigh;
  // Browsers keep music silent until the first tap. If that tap is on this
  // button, it should start the music, not switch it off.
  const toggleMusic = () => { if (!(musicOn && tapStartedMusic())) setMusicOn(!musicOn); };
  return (
    <div className="audio-dock" role="group" aria-label="Audio">
      {music && (
        <button type="button" aria-pressed={musicOn} aria-label="Music" title={musicOn ? 'Music is on' : 'Music is off'} onClick={toggleMusic}>
          <Note weight="bold" size={20} aria-hidden />
        </button>
      )}
      <button type="button" aria-pressed={!muted} aria-label="Sound effects" title={muted ? 'Sound effects are off' : 'Sound effects are on'} onClick={() => setMuted(!muted)}>
        <Speaker weight="bold" size={20} aria-hidden />
      </button>
    </div>
  );
}
