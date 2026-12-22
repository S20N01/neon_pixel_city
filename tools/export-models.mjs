// `npm run models` starts here. Vite loads the TypeScript, the same way it does for the game.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { module } = await runnerImport(fileURLToPath(new URL('./exportModels.ts', import.meta.url)));
await module.exportModels(fileURLToPath(new URL('../models', import.meta.url)));
