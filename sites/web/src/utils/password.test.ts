import { describe, expect, it } from 'vitest';
import { isValidPassword, passwordStrength } from './password';

describe('isValidPassword', () => {
  it('字母+数字且 8-64 位为合法', () => {
    expect(isValidPassword('abc12345')).toBe(true);
    expect(isValidPassword('A1b2c3d4e5f6')).toBe(true);
  });

  it('缺字母或缺数字不合法', () => {
    expect(isValidPassword('abcdefgh')).toBe(false);
    expect(isValidPassword('12345678')).toBe(false);
  });

  it('长度不足或超长不合法', () => {
    expect(isValidPassword('a1')).toBe(false);
    expect(isValidPassword('a1'.padEnd(65, 'x'))).toBe(false);
  });
});

describe('passwordStrength', () => {
  it('空字符串返回 null（不展示强度）', () => {
    expect(passwordStrength('')).toBeNull();
  });

  it('不满足基础规则为弱', () => {
    expect(passwordStrength('abc')).toBe('weak');
    expect(passwordStrength('abcdefgh')).toBe('weak');
  });

  it('满足规则无加分项为弱，有 1 个加分项为中', () => {
    expect(passwordStrength('abcd1234')).toBe('weak');
    expect(passwordStrength('Abcd1234')).toBe('medium');
  });

  it('2 个及以上加分项为强', () => {
    expect(passwordStrength('Abcd12345!')).toBe('strong');
    expect(passwordStrength('Abcd12345678')).toBe('strong');
  });
});
