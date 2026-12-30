import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  if (mode === 'host') {
    return {
      publicDir: false,
      build: {
        emptyOutDir: false,
        lib: { entry: 'src/plugin.ts', name: 'Kairos', formats: ['iife'], fileName: () => 'plugin.js' },
      },
    };
  }
  return { plugins: [viteSingleFile()] };
});
