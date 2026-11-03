# @smart-campus-map/components

web 端共享组件库，web / admin 两端共用。包内分两个区：

- `src/base/`：antd 二次封装与通用基础组件，**不含业务语义**；
- `src/business/`：web / admin 通用的业务共享组件。

依赖方向：`business/` 可以引用 `base/`，**反向禁止**（由 ESLint `no-restricted-imports` 强制，配置见根 `.eslintrc.cjs`）。

## src/base/ 收录标准（需同时满足）

1. 通用基础组件：按钮、输入框、弹窗、空状态这类，任何页面都可能用；
2. 无业务语义：不绑定任何具体业务场景；
3. 有封装价值：统一了默认值 / 交互 / 样式（裸转 export antd 组件没有意义，直接用 antd 即可）。

主题注入（`CampusProvider`：campusTheme + 中文语言包）也归本区，是二次封装的地基。

## src/business/ 收录标准

- 至少在 web 和 admin 两端复用的业务组件（如 POI 卡片）；只在单个应用使用的组件留在该应用的 `src/components/`。

## 封装约定

```tsx
// 透传 antd props + 收敛默认值，不引入业务逻辑
import { Button as AntdButton } from 'antd';
import type { ButtonProps } from 'antd';

export function Button({ type = 'primary', ...rest }: ButtonProps) {
  return <AntdButton type={type} {...rest} />;
}
```

- 目录结构：组件放 `<Name>/index.tsx`（`base/`、`business/` 两区同构）；`src/index.ts` 统一导出；
- 样式一律取 design token（CSS 变量 `--campus-*` 或 `@smart-campus-map/tokens` 的 TS 常量），不写死色值；
- 以源码形式导出，由消费方 Vite 直接编译；react / react-dom / antd 为 peerDependencies，由应用安装。
