// vitest 测试环境初始化
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  // 登录态持久化在 localStorage，用例间互斥清空
  localStorage.clear();
});

// antd 组件依赖的浏览器 API，jsdom 未实现，统一 stub
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

if (!window.ResizeObserver) {
  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
}

// iconfont 生成物加载时取页面最后一个 <script> 读属性，jsdom 默认无 script 标签会抛错，补一个占位
document.head.appendChild(document.createElement('script'));
