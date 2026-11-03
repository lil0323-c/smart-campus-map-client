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
      // base/ 为无业务封装层，禁止反向依赖 business/（AGENTS.md「包归属规则」）
      files: ['packages/web-shared/components/src/base/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': ['error', {
          patterns: [{
            group: ['**/business/**'],
            message: 'base/ 是无业务封装层，禁止引用 business/，共享能力请下沉到 base/'
          }]
        }]
      }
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
