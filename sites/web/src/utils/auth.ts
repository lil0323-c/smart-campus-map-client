// auth 域纯函数（无 IO）
import { USER_ROLE } from '@/enums/auth';
import type { AuthUser } from '@/types/auth';

/** 是否管理员或超级管理员（未登录视为 false），用于管理后台入口等显隐控制 */
export function isAdmin(user: AuthUser | null): boolean {
  return !!user && user.role >= USER_ROLE.ADMIN;
}
