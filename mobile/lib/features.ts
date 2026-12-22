// Ship a smaller first version by listing only the modules you want, e.g. EXPO_PUBLIC_FEATURES=assistant,bills,documents
// Unset means everything that is built is on. Hidden modules keep their data; they are only out of sight.
const raw = process.env.EXPO_PUBLIC_FEATURES;
const on = raw ? new Set(raw.split(',').map((s) => s.trim())) : null;
export const feature = (name: 'assistant' | 'places' | 'vehicles' | 'bills' | 'documents') => !on || on.has(name);
