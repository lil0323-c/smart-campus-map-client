// iconfont 图标组件（SVG symbol 方式）。
// - name 为 iconfont 项目中的图标名（不含 icon- 前缀），如 name="user-circle" 对应 #icon-user-circle；
// - 单色图标颜色跟随 currentColor，由外层文字颜色/token 控制；多色图标保留原色。
import type { CSSProperties } from 'react';
import './iconfont';

export interface IconProps {
  name: string;
  size?: number | string;
  className?: string;
  style?: CSSProperties;
}

export function Icon({ name, size = '1em', className, style }: IconProps) {
  const mergedStyle: CSSProperties = {
    width: size,
    height: size,
    fill: 'currentColor',
    verticalAlign: '-0.15em',
    overflow: 'hidden',
    ...style,
  };
  return (
    <svg className={className} style={mergedStyle} aria-hidden="true">
      <use href={`#icon-${name}`} />
    </svg>
  );
}
