/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Offline build (`vite build --mode offline`): a copy of the game that runs by double-clicking a
 * file, with no server. Paths become relative, everything is one classic script (browsers block
 * module scripts on file://), and scripts/pack-offline.mjs inlines it and zips the folder.
 */
const relativeImages = (): Plugin => ({
  name: 'michi-relative-images',
  enforce: 'pre',
  transform(code, id) {
    if (!/\/src\/.*\.tsx?$/.test(id) || !code.includes('/img/')) return null;
    return code.replace(/(['"`])\/img\//g, '$1./img/');
  },
});

/** Dev only: trailer.html posts the recorded release video here; saved to public/video/. */
const saveTrailer = (): Plugin => ({
  name: 'michi-save-trailer',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__save-trailer', (req, res) => {
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !/^[\w.-]+\.(mp4|webm|jpg)$/.test(name)) {
        res.statusCode = 400;
        res.end('bad request');
        return;
      }
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const dir = path.resolve(import.meta.dirname, 'public/video');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, name), Buffer.concat(chunks));
        res.end('saved');
      });
    });
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), saveTrailer(), ...(mode === 'offline' ? [relativeImages()] : [])],
  server: { port: 5173 },
  ...(mode === 'offline'
    ? {
        base: './',
        build: {
          outDir: 'dist-offline',
          emptyOutDir: true,
          modulePreload: false,
          rollupOptions: { output: { format: 'iife' as const, codeSplitting: false, entryFileNames: 'assets/michi.js' } },
        },
      }
    : {}),
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The whole-town simulation tests run minutes of simulated time; give them headroom on a busy machine.
    testTimeout: 30000,
  },
}));
