import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: true },
  build: {
    target: 'es2022',
    // three.js alone is ~600 kB; it's split into its own long-cacheable chunk.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      // Two pages: the game, and the model viewer at /models/.
      input: { game: 'index.html', models: 'models/index.html' },
      output: {
        // The .glb loader is only for the viewer, so the game doesn't download it.
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/](?!examples[\\/]jsm[\\/]loaders)/ }] },
      },
    },
  },
});
