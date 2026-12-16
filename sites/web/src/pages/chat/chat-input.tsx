// 聊天输入区：Enter 发送 / Shift+Enter 换行 / IME 组合输入期间 Enter 不触发发送；
// 流式期间发送按钮转圈禁用并出现「停止」（SPEC §8.2 发送态）
import { useRef, useState } from 'react';
import { Button, Input } from 'antd';
import styles from './index.module.scss';

interface ChatInputProps {
  streaming: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function ChatInput({ streaming, onSend, onStop }: ChatInputProps) {
  const [value, setValue] = useState('');
  const composingRef = useRef(false);

  const submit = () => {
    const text = value.trim();
    if (!text || streaming) {
      return;
    }
    onSend(text);
    setValue('');
  };

  return (
    <div className={styles.inputBar}>
      <div className={styles.inputBarInner}>
        <Input.TextArea
          value={value}
          autoSize={{ minRows: 1, maxRows: 6 }}
          placeholder="输入你的问题，Enter 发送，Shift+Enter 换行"
          onChange={(e) => setValue(e.target.value)}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          onPressEnter={(e) => {
            if (e.shiftKey || composingRef.current) {
              return;
            }
            e.preventDefault();
            submit();
          }}
        />
        <Button type="primary" loading={streaming} disabled={streaming || !value.trim()} onClick={submit}>
          发送
        </Button>
        {streaming && <Button onClick={onStop}>停止</Button>}
      </div>
    </div>
  );
}
