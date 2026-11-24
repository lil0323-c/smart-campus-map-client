import type { ReactNode } from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { campusTheme } from '@smart-campus-map/web-tokens/theme';

/**
 * 应用级 Provider：注入 campusTheme（antd ThemeConfig）与中文语言包。
 * 内嵌 antd 的 App 组件以启用 message / modal / notification 的上下文能力。
 */
export function CampusProvider({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider theme={campusTheme} locale={zhCN}>
      <AntdApp>{children}</AntdApp>
    </ConfigProvider>
  );
}
