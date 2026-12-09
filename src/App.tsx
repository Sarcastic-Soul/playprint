// Entry. `?dev=<name>` mounts a single dev preview from src/dev/<name>.tsx
// (used while building each game or the world on its own). Otherwise the
// main app flow.
import { lazy, Suspense, type ComponentType } from 'react';
import { ENGINE_VERSION } from './engine';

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

export default function App() {
  const dev = new URLSearchParams(window.location.search).get('dev');
  if (dev) return <DevPreview name={dev} />;
  return (
    <main className="app" style={{ padding: 24 }}>
      <h1 className="display">Playprint</h1>
      <p>Engine v{ENGINE_VERSION}. The flow is being built.</p>
    </main>
  );
}
