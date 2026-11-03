# Flutter 端消费指南

本文面向 `apps/flutter`（smart-campus-map-client monorepo 内，pubspec 包名 `campus_map_app`）的开发者，介绍如何在 Flutter 侧消费 packages/design 产出的 design token。

> 注：Flutter 工程尚未建立，本文档先行就位；建立后按本文执行即可。

## 取用方式：生成直达 lib/

仓库根命令 `pnpm build:tokens` 通过生成器的 `--dart-out` 把 Dart 产物直接输出到 Flutter 工程：

```bash
node packages/design/tokens/build.mjs \
  --web-out packages/web-shared/tokens/dist \
  --dart-out apps/flutter/lib/gen/app_tokens.dart
```

Flutter 侧直接 import 使用：

```dart
import 'package:campus_map_app/gen/app_tokens.dart';
```

产物提交入库（与 web 产物同策略），Flutter 侧无需安装 Node；`packages/design` 源与各端产物同一次提交。

## Dart 使用示例

产物为纯 Dart，类名与字段名如下（全部为 `static const`）：

```dart
import 'package:campus_map_app/gen/app_tokens.dart';

// 颜色：Container / 文字
Container(
  color: CampusColors.primaryBg,        // Color(0x334A63B0)，浅底
  child: Text(
    '银杏大道',
    style: TextStyle(
      color: CampusColors.primary,      // Color(0xFF4A63B0)
      fontSize: CampusTextSize.base,    // 14.0
      height: CampusTextHeight.base / CampusTextSize.base, // 22/14
    ),
  ),
)

// 间距：Padding / EdgeInsets
Padding(padding: EdgeInsets.all(CampusSpacing.lg))            // 16.0
EdgeInsets.symmetric(horizontal: CampusSpacing.sm)            // 8.0

// 圆角：BorderRadius
BorderRadius.circular(CampusRadius.lg)                        // 12.0

// 主题：ThemeData 应用主色
ThemeData(
  colorScheme: ColorScheme.fromSeed(
    seedColor: CampusColors.primary,
    primary: CampusColors.primary,
    error: CampusColors.danger,           // Color(0xFFD9574E)
  ),
)
```

可用类一览：`CampusColors`（色板 + 三态 `primary/primaryHover/primaryBg` 等同名规律 + 分类色 `landscape/academic/life/sport` + 文字/边框/背景）、`CampusSpacing`（xs…xxxl，double）、`CampusRadius`（base/md/lg/round）、`CampusTextSize` 与 `CampusTextHeight`（字号与行高，同档位名）、`CampusMotion`（fast/base/slow 毫秒 + ease 字符串）、`CampusElevation`（CSS 阴影字符串，需自行换算 `BoxShadow`）、`CampusZIndex`、`CampusControlSize`（sm/base/lg）、`CampusModalWidth`（sm 420 / md 600 / lg 900）、`CampusDrawerWidth`（md 600 / lg 900）、`CampusBreakpoint`（tablet 768 / desktop 1280）。

> 注意 `2xl/3xl` 在 Dart 中不是合法标识符，映射为 `xxl/xxxl`（如 `CampusSpacing.xxl = 32.0`）。

## 依赖说明

产物仅 `import 'dart:ui' show Color;`，**不依赖 flutter/material**，可用于纯 Dart 环境；`ThemeData`、`BorderRadius` 等为上例中宿主侧自身的 material import，与产物无关。

## Flutter 侧同步步骤

规范/token 变更后无需任何 Flutter 侧操作——`pnpm build:tokens` 已把最新产物生成到 `lib/gen/`，同一次提交内天然同步。

两端联动的完整流程见 [README.md](./README.md)。
