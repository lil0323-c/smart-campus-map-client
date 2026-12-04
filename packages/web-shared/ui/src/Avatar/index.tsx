// Avatar 二次封装：尺寸收敛为 design token 三档（avatar-sm 24 评论 / avatar-md 32 列表与导航 / avatar-lg 80 资料卡），
// 其余 API 与 antd Avatar 一致（src / icon / children 等透传）
import { Avatar as AntdAvatar } from 'antd';
import type { AvatarProps as AntdAvatarProps } from 'antd';
import { avatarSize } from '@smart-campus-map/web-tokens';

export type AvatarSize = keyof typeof avatarSize;

export interface AvatarProps extends Omit<AntdAvatarProps, 'size'> {
  /** 尺寸档位：sm 24（评论）/ md 32（列表与导航，默认）/ lg 80（资料卡） */
  size?: AvatarSize;
}

export function Avatar({ size = 'md', ...rest }: AvatarProps) {
  return <AntdAvatar size={avatarSize[size]} {...rest} />;
}
