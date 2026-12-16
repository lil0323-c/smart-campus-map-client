module.exports = {
  root: true,
  env: {
    browser: true,
    es2021: true,
    node: true
  },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended'
  ],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true }
  },
  plugins: ['react-hooks', 'react-refresh'],
  // packages/design 为规范源（规范流程见其 AGENTS.md）；packages/web-shared/tokens 为 token 产物包；**/dist 为各包构建产物
  ignorePatterns: ['**/dist', 'node_modules', 'packages/design', 'packages/web-shared/tokens'],
  overrides: [
    {
      // CLI 脚本以 console 为正常输出手段
      files: ['scripts/**/*.mjs'],
      rules: { 'no-console': 'off' }
    },
    {
      // 网络请求分工 + 图标收口 + 导入路径（防偏移）：业务代码禁止直接依赖 axios / fetch / ant-design 图标，
      // RPC 一律走 services/core/request.ts，fetch 仅允许用于 services/core/sse.ts 的流式场景，
      // 图标一律用 @smart-campus-map/web-icon 的 Icon 组件，跨目录引用一律用别名 @/（禁止 ../ 上跳）
      files: ['sites/*/src/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': ['error', {
          paths: [{
            name: 'axios',
            message: 'RPC 请求请使用 services/core/request.ts 导出的 get/post/patch/del，不要直接依赖 axios'
          }, {
            name: '@ant-design/icons',
            message: '图标请使用 @smart-campus-map/web-icon 的 Icon 组件，不要直接依赖 ant-design 图标'
          }],
          patterns: [{
            group: ['../**'],
            message: '跨目录引用请使用别名 @/（指向 src/），禁止 ../ 上跳；同目录文件保持 ./ 相对引用'
          }]
        }],
        'no-restricted-globals': ['error', {
          name: 'fetch',
          message: 'fetch 仅允许用于 services/core/sse.ts 的流式场景；RPC 请走 services/core/request.ts'
        }]
      }
    },
    {
      // 图标收口（共享层同样适用）：web-ui / web-components 内也不得引 ant-design 图标
      files: ['packages/web-shared/*/src/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': ['error', {
          paths: [{
            name: '@ant-design/icons',
            message: '图标请使用 @smart-campus-map/web-icon 的 Icon 组件，不要直接依赖 ant-design 图标'
          }]
        }]
      }
    },
    {
      // 白名单：RPC 底座是唯一直接依赖 axios 的文件
      files: ['sites/*/src/services/core/request.ts'],
      rules: { 'no-restricted-imports': 'off' }
    },
    {
      // 白名单：SSE 流式底座是唯一直接使用 fetch 的文件
      files: ['sites/*/src/services/core/sse.ts'],
      rules: { 'no-restricted-globals': 'off' }
    }
  ],
  rules: {
    // ---- 排版风格（layout 级，lint-staged 提交时自动修复） ----
    // 语句末尾必须加分号
    semi: ['error', 'always'],
    // JS 字符串用单引号（含引号的字符串允许双引号豁免）
    quotes: ['error', 'single', { avoidEscape: true }],
    // JSX 属性保持 HTML 惯例用双引号（与 JS 字符串单引号互不影响）
    'jsx-quotes': ['error', 'prefer-double'],

    // ---- 代码质量（命中即拦截提交） ----
    // 禁遗留调试输出（console.error 允许，脚本目录见 overrides）
    'no-console': ['warn', { allow: ['error'] }],
    // 强制 === / !==，禁 == / !=
    eqeqeq: ['error', 'always'],
    // 禁 var
    'no-var': 'error',
    // 不再改写的 let 必须用 const
    'prefer-const': 'error',

    // ---- TypeScript ----
    // 纯类型导入统一写成 import type { X }（利于构建器剔除类型导入）
    '@typescript-eslint/consistent-type-imports': 'error',
    // 允许 any（本项目暂不禁，需要收紧时改为 warn/error）
    '@typescript-eslint/no-explicit-any': 'off',

    // ---- React ----
    // hooks 只能在组件/自定义 hook 顶层调用
    'react-hooks/rules-of-hooks': 'error',
    // hooks 依赖数组必须写全（漏依赖是常见 bug 源）
    'react-hooks/exhaustive-deps': 'warn',
    // 组件文件只导出组件，保证 Vite 热更新不失效
    'react-refresh/only-export-components': 'warn'
  }
};
