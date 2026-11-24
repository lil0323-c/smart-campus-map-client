import { Button as AntdButton } from 'antd';
import type { ButtonProps } from 'antd';

/**
 * Button（封装示例）：透传 antd Button 全部 props，仅统一默认类型。
 * 新封装的组件按此模式编写：透传 + 收敛默认值，不新增业务逻辑。
 */
export function Button({ type = 'primary', ...rest }: ButtonProps) {
  return <AntdButton type={type} {...rest} />;
}

export type { ButtonProps };
