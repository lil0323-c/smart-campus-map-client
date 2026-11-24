# @smart-campus-map/web-ui

web 端 UI 基础库：antd 二次封装与通用基础组件，**不含业务语义**，web / admin 两端共用。

## 目录语义（web-shared 分组）

`packages/web-shared/` 是 **web 平台共享包**的分组目录：

- `ui/`（本包）：antd 二次封装 + 通用基础组件，无业务语义；
- `components/`（未来）：web / admin 通用**业务**组件，依赖本包；出现第一个真正两端复用的业务组件时才建包，只在单个应用使用的组件留在该应用的 `src/components/`；
- `tokens/`：design 产物（CSS 变量与 TS 常量），由 `pnpm build:tokens` 生成，禁止手改。

未来移动端进仓时建立与之平行的 `packages/mobile-shared/`（Flutter widget 库），平台维度由分组目录承载。

## 收录标准（需同时满足）

1. 通用基础组件：按钮、输入框、弹窗、空状态这类，任何页面都可能用；
2. 无业务语义：不绑定任何具体业务场景；
3. 有封装价值：统一了默认值 / 交互 / 样式（裸转 export antd 组件没有意义，直接用 antd 即可）。

主题注入（`CampusProvider`：campusTheme + 中文语言包）也归本包，是二次封装的地基。

## 封装约定

```tsx
// 透传 antd props + 收敛默认值，不引入业务逻辑
import { Button as AntdButton } from 'antd';
import type { ButtonProps } from 'antd';

export function Button({ type = 'primary', ...rest }: ButtonProps) {
  return <AntdButton type={type} {...rest} />;
}
```

- 目录结构：组件放 `src/<Name>/index.tsx`，`src/index.ts` 统一导出；
- 样式一律取 design token（CSS 变量 `--campus-*` 或 `@smart-campus-map/web-tokens` 的 TS 常量），不写死色值；
- 以源码形式导出，由消费方 Vite 直接编译；react / react-dom / antd 为 peerDependencies，由应用安装；
- 业务组件包（`components/`，未来）可以引用本包，**本包禁止反向引用业务组件**——由包依赖拓扑强制（本包 package.json 不声明对业务包的依赖）。
