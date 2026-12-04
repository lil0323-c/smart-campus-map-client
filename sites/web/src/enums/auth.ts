// auth 域值级枚举（类型定义归 types/auth.ts，与 services/auth.ts 同域对应）

/** 用户角色（AuthUser.role 的取值） */
export const USER_ROLE = {
  /** 普通用户 */
  USER: 1,
  /** 管理员 */
  ADMIN: 2,
  /** 超级管理员 */
  SUPER_ADMIN: 3,
} as const;

/** 角色联合类型：1 | 2 | 3 */
export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];
