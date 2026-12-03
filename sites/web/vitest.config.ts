// sites/web 的 vitest 配置：jsdom 环境跑 React 组件测试
// 独立于根目录 scripts/ 的 vitest 运行（根 test:hooks 不受影响），根脚本经 test:web 调用
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
