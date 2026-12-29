/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({ server: { port: 5174 }, optimizeDeps: { include: ['three', 'three/examples/jsm/utils/BufferGeometryUtils.js', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/geometries/RoundedBoxGeometry.js'] }, test: { include: ['tests/**/*.test.ts'] } });
