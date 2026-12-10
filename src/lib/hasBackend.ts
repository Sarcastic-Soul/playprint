// Whether this build has a backend (amplify_outputs.json present). Only
// checks that the file exists, so screens can ask without loading the
// outputs or the API code (those load with src/lib/backend.ts).
const lazyOutputs = import.meta.glob<{ default: Record<string, unknown> }>('../../amplify_outputs.json');
export const hasBackend = (): boolean => Object.keys(lazyOutputs).length > 0;
