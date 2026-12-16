// 首进欢迎卡：无消息时显示于聊天区中央（PRD §3.5），发出首条消息后由消息流接管不再出现；
// 快捷问题 chips 点击直接发送（游客走登录弹窗就地登录后续发，与对话中 chips 同链路）
import { QuickQuestionChips } from './quick-question-chips';
import styles from './index.module.scss';

interface WelcomeCardProps {
  onPick: (question: string) => void;
}

export function WelcomeCard({ onPick }: WelcomeCardProps) {
  return (
    <div className={styles.welcome}>
      <span className={styles.welcomeAvatar}>AI</span>
      <h2 className={styles.welcomeTitle}>你好，我是校园 AI 助手</h2>
      <p className={styles.welcomeSubtitle}>问我校园场所、食堂、办事等大小事</p>
      <QuickQuestionChips variant="welcome" onPick={onPick} />
    </div>
  );
}
