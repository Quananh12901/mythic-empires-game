/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'https://mythic-empires.pages.dev',
        changeOrigin: true,
      },
    },
  },
  // Nhiều bài kiểm thử chạy trọn một trận mô phỏng, trên máy đang bận có thể lâu hơn 5 giây mặc định.
  test: { testTimeout: 30_000 },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      // Tách Phaser ra file riêng để trình duyệt giữ cache khi code game thay đổi.
      output: { manualChunks: (id: string) => (id.includes('node_modules/phaser') ? 'phaser' : undefined) },
    },
  },
});
