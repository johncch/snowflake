import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Builds to one self-contained dist/index.html that can be hosted or published anywhere.
export default defineConfig({ plugins: [viteSingleFile()] });
