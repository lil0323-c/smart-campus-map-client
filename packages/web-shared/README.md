# packages/web-shared

web 端共享层：`ui/`（基础组件）、`icon/`（图标）、`tokens/`（design token 产物分发）、`components/`（通用业务组件，规划位）。各包明细见其 README。

## 依赖约定

- 包间依赖一律用 `workspace:*` 协议；
- 本层下含 react / react-dom / antd 依赖的包，必须将其声明为 peerDependencies，由应用安装，禁止重复打包。
