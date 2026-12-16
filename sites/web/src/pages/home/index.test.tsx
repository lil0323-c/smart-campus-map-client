// 首页测试：「开始对话」轻量入口跳转对话页
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { HomePage } from '.';

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/chat" element={<div>对话页内容</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('HomePage', () => {
  it('点击「开始对话」跳转对话页', async () => {
    renderHome();

    await userEvent.click(screen.getByRole('link', { name: '开始对话' }));
    expect(await screen.findByText('对话页内容')).toBeInTheDocument();
  });
});
