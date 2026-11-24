# @smart-campus-map/admin

河中医智慧校园的管理后台，面向运营/管理员的 POI 数据维护工具。

## 介绍

前台地图上展示的每一个地点，都由本后台维护：POI 数据的总览统计与增删改查、分类信息查看等，是校园地图数据的管理入口。

分类与配色属于设计规范的一部分，后台只读展示；如需调整，走 `packages/design` 的规范修改流程，全端同步生效。

## 技术要点

- React 19 + antd v6 + Vite，主题由 `@smart-campus-map/web-tokens` 的 `campusTheme` 驱动；
- 与前台共用 `@smart-campus-map/web-ui` 的 antd 二次封装与通用基础组件；两端通用业务组件未来归 `@smart-campus-map/web-components`；
- 环境配置见 `.env.development` / `.env.production`，通过 `VITE_USE_MOCK` 切换本地 mock 与真实后端。
