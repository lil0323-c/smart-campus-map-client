// 认证域类型定义
// 来源：后端 OpenAPI（Apifox 导出，servers: http://localhost:8080），接口前缀 /api/auth
import type { UserRole } from '@/enums/auth';

/** 注册参数（POST /api/auth/register） */
export interface RegisterParams {
  /** 用户名，3-50 字符 */
  username: string;
  /** 密码，8-64 字符 */
  password: string;
  /** 昵称，未填时使用用户名 */
  nickname?: string;
}

/** 登录参数（POST /api/auth/login） */
export interface LoginParams {
  username: string;
  password: string;
  /** 客户端类型，不传默认 web */
  client?: 'web' | 'android' | 'ios';
}


/** 修改密码参数（POST /api/auth/change-password） */
export interface ChangePasswordParams {
  /** 原密码 */
  oldPassword: string;
  /** 新密码，8-64 字符 */
  newPassword: string;
}

/** 登录用户信息 */
export interface AuthUser {
  /**
   * 用户 ID。OpenAPI 声明为 int64，但后端 JacksonConfig 将 Long 全局序列化为
   * 字符串（防 JS 精度丢失），故前端按 string 处理
   */
  id: string;
  /** 用户名 */
  username: string;
  /** 昵称 */
  nickname: string;
  /** 头像 URL */
  avatarUrl: string;
  /** 个人简介 */
  bio: string;
  /** 角色（取值见 enums/auth.ts 的 USER_ROLE） */
  role: UserRole;
  /** 状态：0-禁用 1-正常 */
  status: 0 | 1;
}

/** 登录/刷新令牌结果（同构 LoginVO，返回新 token 与用户信息；注册不返回，仅登录与刷新） */
export interface LoginResult {
  /** 访问令牌 */
  accessToken: string;
  /** 令牌类型，如 Bearer */
  tokenType: string;
  /** 访问令牌有效期（秒） */
  expiresIn: number;
  /** 用户信息 */
  user: AuthUser;
}
