import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PasswordInput } from '.';

describe('PasswordInput', () => {
  it('弱密码显示「弱」强度提示', () => {
    render(<PasswordInput value="abcd1234" showStrength />);
    expect(screen.getByText('弱')).toBeInTheDocument();
  });

  it('强密码显示「强」强度提示', () => {
    render(<PasswordInput value="Abcd12345!" showStrength />);
    expect(screen.getByText('强')).toBeInTheDocument();
  });

  it('未开启 showStrength 不渲染强度提示', () => {
    render(<PasswordInput value="abcd1234" />);
    expect(screen.queryByText('弱')).not.toBeInTheDocument();
    expect(screen.queryByText('强')).not.toBeInTheDocument();
  });

  it('空值不渲染强度提示', () => {
    render(<PasswordInput value="" showStrength />);
    expect(screen.queryByText('弱')).not.toBeInTheDocument();
  });
});
