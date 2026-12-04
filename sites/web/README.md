# @smart-campus-map/web

河中医智慧校园前台，面向师生的校园导览应用。

## 介绍

以校园地图为核心的单页应用，帮助师生快速找到校内地点：教学楼、食堂、宿舍、场馆、景点等 POI 标注在地图上，支持检索、筛选与详情查看。

## 技术要点

- React 19 + antd v6 + Vite + react-router-dom v7，主题由 `@smart-campus-map/web-tokens` 的 `campusTheme` 驱动；
- 通用基础组件统一由 `@smart-campus-map/web-ui` 承载（antd 二次封装与主题注入），本应用只负责页面组装与数据获取；两端通用业务组件未来归 `@smart-campus-map/web-components`；
- 样式：sass + CSS Modules，视觉值一律 `var(--campus-*)` token；目录组织、样式与命名约定见 [../AGENTS.md](../AGENTS.md)；
- 网络：RPC 经 `src/services/core/request.ts`（axios 封装：token 注入 / 信封解包 / 401 静默刷新并重放原请求 / 统一错误提示；refresh token 为后端种下的 HttpOnly Cookie，前端不接触）；`/api` 请求由 Vite dev 代理转发到后端（默认 http://localhost:8080），开发态直连联调无跨域问题；生产部署需由部署层转发 `/api`（nginx 反代，或后端 CORS 白名单放开前端域名）；
- 测试：vitest + jsdom + Testing Library（`pnpm test`，或根目录 `pnpm test:web`），测试与源码同目录。
