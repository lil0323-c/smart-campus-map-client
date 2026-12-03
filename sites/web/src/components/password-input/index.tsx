// 带强度提示的密码输入框（注册、修改密码共用）。
// 遵循 antd Form 受控协议（value/onChange），可直接作为 Form.Item 的子控件。
import { Input } from 'antd';
import { passwordStrength } from '../../utils/password';
import type { PasswordStrength } from '../../utils/password';
import styles from './index.module.scss';

const STRENGTH_TEXT: Record<PasswordStrength, string> = {
  weak: '弱',
  medium: '中',
  strong: '强',
};

interface PasswordInputProps {
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  /** 展示强度提示条（输入首个字符后出现） */
  showStrength?: boolean;
}

export function PasswordInput({ value = '', onChange, placeholder, showStrength = false }: PasswordInputProps) {
  const strength = showStrength ? passwordStrength(value) : null;

  return (
    <div className={styles.wrap}>
      <Input.Password
        value={value}
        placeholder={placeholder}
        autoComplete="new-password"
        onChange={(e) => onChange?.(e.target.value)}
      />
      {strength && (
        <div className={styles.strength}>
          <span className={styles.bar} data-level={strength} />
          <span className={styles.text} data-level={strength}>
            {STRENGTH_TEXT[strength]}
          </span>
        </div>
      )}
    </div>
  );
}
