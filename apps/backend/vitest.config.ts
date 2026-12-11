import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC serve per i decorator di NestJS (emitDecoratorMetadata), che esbuild non supporta.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    environment: 'node',
  },
});
