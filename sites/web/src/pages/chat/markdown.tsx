// 助手消息 Markdown 渲染：markdown-it zero 预设上按白名单开启规则
// （标题 / 加粗斜体 / 有序无序列表 / 链接 / 围栏与缩进代码块 / 行内代码），
// 原生 HTML 规则不开启，一律转义防 XSS；链接强制新窗口打开
import { useMemo } from 'react';
import MarkdownIt from 'markdown-it';
import styles from './index.module.scss';

const md = new MarkdownIt('zero', { linkify: false }).enable([
  // 块级：code 是代码块的缩进形态，与 fence 产出相同的 pre>code
  'heading',
  'list',
  'fence',
  'code',
  // 行内：newline 只界定行内解析边界（breaks 关闭，不产出 <br>）；
  // escape/entity 只做文本转义，不产出标签
  'emphasis',
  'link',
  'backticks',
  'newline',
  'escape',
  'entity',
]);

// 链接一律新窗口打开并阻断反向 referrer（回答中的校园外链不接管当前页）
const renderLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('target', '_blank');
  tokens[idx].attrSet('rel', 'noreferrer noopener');
  return renderLinkOpen(tokens, idx, options, env, self);
};

interface MarkdownViewProps {
  content: string;
}

export function MarkdownView({ content }: MarkdownViewProps) {
  const html = useMemo(() => md.render(content), [content]);
  // markdown-it 对输入中的原生 HTML 只转义不渲染，注入安全
  return <div className={styles.docFlow} dangerouslySetInnerHTML={{ __html: html }} />;
}
