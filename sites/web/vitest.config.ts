// sites/web 的 vitest 配置：jsdom 环境跑 React 组件测试
// 独立于根目录 scripts/ 的 vitest 运行（根 test:hooks 不受影响），根脚本经 test:web 调用
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // 别名 @/ 指向 src/，与 tsconfig paths、vite.config.ts 三处保持一致
    alias: { '@': new URL('./src', import.meta.url).pathname },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
