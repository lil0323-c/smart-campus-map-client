# @smart-campus-map/web

河中医智慧校园前台，面向师生的校园导览应用。

## 介绍

以校园地图为核心的单页应用，帮助师生快速找到校内地点：教学楼、食堂、宿舍、场馆、景点等 POI 标注在地图上，支持检索、筛选与详情查看。

## 技术要点

- React 19 + antd v6 + Vite，主题由 `@smart-campus-map/web-tokens` 的 `campusTheme` 驱动；
- 通用基础组件统一由 `@smart-campus-map/web-ui` 承载（antd 二次封装与主题注入），本应用只负责页面组装与数据获取；两端通用业务组件未来归 `@smart-campus-map/web-components`；
- 环境配置见 `.env.development` / `.env.production`，通过 `VITE_USE_MOCK` 切换本地 mock 与真实后端。
