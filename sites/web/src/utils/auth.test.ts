import { describe, expect, it } from 'vitest';
import { USER_ROLE } from '@/enums/auth';
import type { AuthUser } from '@/types/auth';
import { isAdmin } from './auth';

function buildUser(role: AuthUser['role']): AuthUser {
  return { id: '1', username: 'u', nickname: 'n', avatarUrl: '', bio: '', role, status: 1 };
}

describe('isAdmin', () => {
  it('未登录返回 false', () => {
    expect(isAdmin(null)).toBe(false);
  });

  it('普通用户返回 false', () => {
    expect(isAdmin(buildUser(USER_ROLE.USER))).toBe(false);
  });

  it('管理员与超级管理员返回 true', () => {
    expect(isAdmin(buildUser(USER_ROLE.ADMIN))).toBe(true);
    expect(isAdmin(buildUser(USER_ROLE.SUPER_ADMIN))).toBe(true);
  });
});
