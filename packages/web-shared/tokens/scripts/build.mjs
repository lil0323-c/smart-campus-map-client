#!/usr/bin/env node
// 薄封装：调用 packages/design 的 token 生成器，将 web 产物（tokens.css / index.js / theme.js 及 d.ts）输出到本包 dist/
// flutter 产物出口：待 apps/flutter 迁入后改为 apps/flutter/lib/gen/app_tokens.dart（现输出到临时文件）
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const designBuild = join(pkgRoot, '..', '..', 'design', 'tokens', 'build.mjs');

if (!existsSync(designBuild)) {
  console.error('[tokens] 未找到 packages/design 的生成器，请确认目录结构完整');
  process.exit(1);
}

execFileSync(
  process.execPath,
  [designBuild, '--web-out', join(pkgRoot, 'dist'), '--dart-out', join(tmpdir(), 'app_tokens.dart')],
  { stdio: 'inherit' },
);
