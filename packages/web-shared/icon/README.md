# @smart-campus-map/web-icon

web 端图标包：iconfont 源（SVG symbol）+ Icon 组件，是全站（sites/web、sites/admin）统一的图标出口。各站点只经本包的 Icon 组件消费图标，不直接引用字体文件或 symbol 源。

## 图标源头与更新流程

图标唯一源头是 iconfont.cn 平台项目（SmartCampusMap，图标前缀 `icon-`）：

1. 在平台项目内新增图标（Font Class 命名：`icon-` 前缀 + 英文 kebab-case 语义名，如 `icon-user-circle`）；
2. 项目页选 **Symbol** 方式下载代码，取其中 `iconfont.js`；
3. 整文件替换 `src/iconfont.ts`（保留文件头的生成物说明与 eslint-disable 注释），禁止手工编辑图标内容。

同一图形只传一次、多场景共用；颜色/尺寸一律由样式侧控制，不传彩色版本。

## 使用

```tsx
import { Icon } from '@smart-campus-map/web-icon';

<Icon name="user-circle" size={16} />
```

- 单色图标颜色跟随 `currentColor`，由外层文字颜色/token 控制；
- `name` 不含 `icon-` 前缀，对应 `#icon-<name>`。
