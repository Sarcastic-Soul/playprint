// Entry. `?dev=<name>` mounts a single dev preview from src/dev/<name>.tsx
// (used while building each game or the world on its own). Otherwise the
// main app flow. `?gallery` shows every land, house and item; `?stats` the
// anonymous totals; `?town` the homes people listed; `?g=<code>` a group;
// `?host=<code>` a live game's big screen and `?live=<code>` a phone in it.
import { lazy, Suspense, type ComponentType } from 'react';
import { Flow } from './app/Flow';
import { AudioDock } from './app/AudioDock';

const Gallery = lazy(() => import('./app/Gallery'));
const Stats = lazy(() => import('./app/Stats'));
const Town = lazy(() => import('./app/Town'));
const Group = lazy(() => import('./app/Group'));
const LiveHost = lazy(() => import('./app/LiveHost'));
const LivePlay = lazy(() => import('./app/LivePlay'));

const devModules = import.meta.glob<{ default: ComponentType }>('./dev/*.tsx');
// Created once at module load, never during render.
const devPreviews = Object.fromEntries(Object.entries(devModules).map(([path, load]) => [path.slice(6, -4), lazy(load)]));

function DevPreview({ name }: { name: string }) {
  const Comp = devPreviews[name];
  if (!Comp) {
    return (
      <main className="app" style={{ padding: 24 }}>
        <p>No dev preview called "{name}". Available: {Object.keys(devPreviews).join(', ') || 'none'}</p>
      </main>
    );
  }
  return (
    <Suspense fallback={null}>
      <Comp />
    </Suspense>
  );
}

function Page() {
  const dev = new URLSearchParams(window.location.search).get('dev');
  if (dev) return <DevPreview name={dev} />;
  if (new URLSearchParams(window.location.search).has('gallery')) {
    return (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    );
  }
  if (new URLSearchParams(window.location.search).has('g')) {
    return (
      <Suspense fallback={null}>
        <Group />
      </Suspense>
    );
  }
  if (new URLSearchParams(window.location.search).has('host')) {
    return (
      <Suspense fallback={null}>
        <LiveHost />
      </Suspense>
    );
  }
  if (new URLSearchParams(window.location.search).has('live')) {
    return (
      <Suspense fallback={null}>
        <LivePlay />
      </Suspense>
    );
  }
  if (new URLSearchParams(window.location.search).has('town')) {
    return (
      <Suspense fallback={null}>
        <Town />
      </Suspense>
    );
  }
  if (new URLSearchParams(window.location.search).has('stats')) {
    return (
      <Suspense fallback={null}>
        <Stats />
      </Suspense>
    );
  }
  return <Flow />;
}

// Every page gets the music and sound switches. Phones in a live game play no
// music, so they only get the sound switch.
export default function App() {
  const live = new URLSearchParams(window.location.search).has('live');
  return (
    <>
      <Page />
      <AudioDock music={!live} />
    </>
  );
}
