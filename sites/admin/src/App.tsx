import { Typography } from 'antd';

export function App() {
  return (
    <div
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--campus-color-bg-layout)',
      }}
    >
      <Typography.Title style={{ color: 'var(--campus-color-primary)' }}>
        河中医智慧校园管理后台
      </Typography.Title>
      <Typography.Text type="secondary">后台应用 · 页面建设中</Typography.Text>
    </div>
  );
}
