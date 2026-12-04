// 密码校验与强度计算（纯函数，无 IO）

/** 密码规则：8-64 位，至少包含一个字母和一个数字（与后端 OpenAPI 一致：minLength 8 / maxLength 64） */
export const PASSWORD_PATTERN = /^(?=.*[a-zA-Z])(?=.*\d).{8,64}$/;

export function isValidPassword(pwd: string): boolean {
  return PASSWORD_PATTERN.test(pwd);
}

export type PasswordStrength = 'weak' | 'medium' | 'strong';

/**
 * 强度启发式（仅注册/改密的提示，不参与提交校验）：
 * 不满足基础规则即 weak；满足规则后按加分项计档——
 * 加分项：长度 ≥12、同时含大小写字母、含特殊字符；
 * 0 个加分项 weak、1 个 medium、≥2 个 strong。
 */
export function passwordStrength(pwd: string): PasswordStrength | null {
  if (!pwd) {
    return null;
  }
  if (!isValidPassword(pwd)) {
    return 'weak';
  }
  let score = 0;
  if (pwd.length >= 12) {
    score += 1;
  }
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) {
    score += 1;
  }
  if (/[^a-zA-Z0-9]/.test(pwd)) {
    score += 1;
  }
  if (score >= 2) {
    return 'strong';
  }
  return score === 1 ? 'medium' : 'weak';
}
