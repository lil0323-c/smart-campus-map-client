#!/usr/bin/env node
// design-watch 裁判层：判断编辑后的文件该触发哪类 design 检查，纯函数，零副作用。
//
// 【契约】planPostEdit({ input, cwd })
//   input —— 文件路径取 input.file_path ?? input.path；写入内容取 writtenContent(input)
//   cwd   —— 项目根目录（用于绝对路径归一）
//   返回：
//     { action: 'skip' }
//     { action: 'report-colors', rel, violations }  —— 源码写入颜色字面值，即时提醒
//     { action: 'run-checks', rel, scope: { dist, spec } } —— 触发产物同步 / SPEC 一致性校验
// 契约演化原则见 pre-tool-guard.judge.mjs 文件头。
//
// 触发范围（其余文件 skip，保证开销可忽略）：
//   packages/design/tokens/tokens.json
//   packages/design/tokens/build.mjs
//   packages/design/docs/DESIGN-SPEC.md / DESIGN-SPEC-APP.md
//   packages/web-shared/tokens/dist/**
//   packages/web-shared/tokens/scripts/build.mjs（封装出口，改动影响产物去向）
//     —— 以上触发产物同步 / SPEC 一致性校验
//   源码目录（SCAN_DIRS，见 design-consistency.mjs）下的 .ts/.tsx/.css/.less/.scss/.sass
//     —— 扫描本次写入的内容（Edit 的 new_string / Write 的 content），
//        含写死色值（hex / 颜色函数 / CSS 颜色关键字）时即时提醒改用 token
//        （// design-allow 行豁免）；
//        这是写入瞬间的提示层，硬门禁仍是回合结束与提交时的 check:design
import { findHardcodedColors, SCAN_DIRS, SCAN_EXTS } from '../../husky/design-consistency.mjs';

import { extOf, normalizeRel } from '../path-util.mjs';

// 文件分类：决定本次编辑触发哪类检查（或不触发）。纯函数，供单测直接调用
export function classify(rel) {
  return {
    tokens: rel === 'packages/design/tokens/tokens.json',
    build: rel === 'packages/design/tokens/build.mjs',
    dist: rel.startsWith('packages/web-shared/tokens/dist/'),
    wrapper: rel === 'packages/web-shared/tokens/scripts/build.mjs',
    spec: /^packages\/design\/docs\/DESIGN-SPEC(-APP)?\.md$/.test(rel),
    src: SCAN_EXTS.has(extOf(rel)) && SCAN_DIRS.some((d) => rel.startsWith(d + '/')),
  };
}

// 取本次写入的文本：Write 的 content / Edit 的 new_string / MultiEdit 的各 edits
export function writtenContent(input) {
  if (typeof input.content === 'string') return input.content;
  if (typeof input.new_string === 'string') return input.new_string;
  if (Array.isArray(input.edits)) {
    return input.edits.map((e) => e?.new_string ?? '').join('\n');
  }
  return '';
}

export function planPostEdit({ input, cwd }) {
  const rel = normalizeRel(input?.file_path ?? input?.path ?? '', cwd);
  const kind = classify(rel);

  const watched = kind.tokens || kind.build || kind.dist || kind.wrapper || kind.spec || kind.src;
  if (!watched) return { action: 'skip' };

  if (kind.src) {
    const content = writtenContent(input);
    const violations = content ? findHardcodedColors(content.split('\n')) : [];
    if (violations.length) return { action: 'report-colors', rel, violations };
    return { action: 'skip' };
  }

  return {
    action: 'run-checks',
    rel,
    scope: {
      dist: kind.tokens || kind.build || kind.dist || kind.wrapper,
      spec: kind.tokens || kind.spec,
    },
  };
}
