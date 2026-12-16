// 快捷问题 chips：8 条内置问题（PRD §2.3.1）。首进时在欢迎卡下方居中展示，
// 对话中常驻输入区上方横向滚动；点击直接发送，流式期间禁点
import styles from './index.module.scss';

const QUICK_QUESTIONS = [
  '图书馆几点关门？',
  '推荐一个适合自习的地方',
  '今天食堂有什么推荐？',
  '校园网怎么连接？',
  '校医院几点上班？',
  '失物招领处在哪里？',
  '体育馆怎么预约？',
  '奖学金什么时候评？',
];

interface QuickQuestionChipsProps {
  /** welcome：欢迎卡内居中换行；inline：输入区上方横向滚动 */
  variant: 'welcome' | 'inline';
  /** 流式回答期间禁止发起新问题 */
  disabled?: boolean;
  onPick: (question: string) => void;
}

export function QuickQuestionChips({ variant, disabled, onPick }: QuickQuestionChipsProps) {
  return (
    <div className={variant === 'welcome' ? styles.chipsWelcome : styles.chipsInline}>
      {QUICK_QUESTIONS.map((question) => (
        <button
          key={question}
          type="button"
          className={styles.chip}
          disabled={disabled}
          onClick={() => onPick(question)}
        >
          {question}
        </button>
      ))}
    </div>
  );
}
