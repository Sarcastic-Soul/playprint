// One mute switch for the game sounds, remembered in this browser.
import { useEffect, useState } from 'react';
import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { isMuted, onMuted, setMuted } from '../lib/sound';

export function SoundToggle({ label = false }: { label?: boolean }) {
  const [muted, set] = useState(isMuted);
  useEffect(() => onMuted(set), []);
  const Icon = muted ? SpeakerSlash : SpeakerHigh;
  return (
    <button type="button" className={label ? 'link' : 'sound-btn'} aria-pressed={!muted} aria-label={label ? undefined : 'Sound'} onClick={() => setMuted(!muted)}>
      <Icon weight="bold" size={label ? 18 : 20} aria-hidden /> {label && (muted ? 'Sound is off' : 'Sound is on')}
    </button>
  );
}
