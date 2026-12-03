// 路由装配：页面不做登录限制（需登录的操作弹登录弹窗）；/ 首页与 /chat 走应用骨架，
// /login、/register 走认证单卡布局；未匹配重定向首页
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/auth-context';
import { LoginModalProvider } from './contexts/login-modal-context';
import { AppLayout } from './layouts/app-layout';
import { ChatPage } from './pages/chat';
import { HomePage } from './pages/home';
import { LoginPage } from './pages/login';
import { RegisterPage } from './pages/register';

export function App() {
  return (
    <AuthProvider>
      <LoginModalProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/chat" element={<ChatPage />} />
          </Route>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </LoginModalProvider>
    </AuthProvider>
  );
}
