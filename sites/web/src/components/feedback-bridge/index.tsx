// 把 antd 的 message 注入 core/request 的错误提示出口。
// core 层不依赖 React，全局提示通过这里的桥接获得 antd 上下文（主题/国际化）。
import { App as AntdApp } from 'antd';
import { useEffect } from 'react';
import { setErrorNotifier } from '../../services/core/request';

export function FeedbackBridge() {
  const { message } = AntdApp.useApp();

  useEffect(() => {
    setErrorNotifier((msg) => message.error(msg));
  }, [message]);

  return null;
}
