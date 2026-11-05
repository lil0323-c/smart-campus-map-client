#!/usr/bin/env node
// 路径工具：normalizeRel 归一化（绝对路径 → 相对项目根）与 extOf 扩展名判定，
// 供需要按项目内路径/文件类型判定的钩子共用（pre-tool-guard / design-watch /
// format-edit / mark-edit）。
// normalizeRel 必须带 '/' 边界比较：纯 startsWith(cwd) 会把 /repo 的兄弟前缀路径
// （如 /repo-other/x、/reposcripts/x.mjs）误切成项目内路径，造成误报或错误分类
// （该 bug 曾出现两次）。
export function normalizeRel(rawPath, cwd) {
  const base = String(cwd).replace(/\/$/, '');
  return rawPath.startsWith(`${base}/`) ? rawPath.slice(base.length + 1) : rawPath;
}

// 取扩展名并小写化（'.CSS' → '.css'），无扩展名返回空串
export function extOf(file) {
  const i = file.lastIndexOf('.');
  return i < 0 ? '' : file.slice(i).toLowerCase();
}
