import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node20',
  clean: true,
  banner: { js: '#!/usr/bin/env node' },
  // Workspace packages export TypeScript source, so they're bundled rather than imported at runtime.
  noExternal: ['@onthestack/cards'],
});
