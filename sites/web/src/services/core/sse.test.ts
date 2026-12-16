// SSE 帧解析器单测：跨 chunk 拼接、CRLF、多行 data、注释心跳、尾帧冲刷
// （多行 data 与无尾空行的 done 帧为后端实测捕获的真实形态）
import { describe, expect, it } from 'vitest';
import type { SseMessage } from './sse';
import { createSseParser } from './sse';

function collect() {
  const messages: SseMessage[] = [];
  const parser = createSseParser((msg) => messages.push(msg));
  return { messages, parser };
}

describe('createSseParser', () => {
  it('解析单个完整帧', () => {
    const { messages, parser } = collect();
    parser.push('event:delta\ndata:你好\n\n');
    expect(messages).toEqual([{ event: 'delta', data: '你好' }]);
  });

  it('跨 chunk 拼接：事件拆成多段喂入', () => {
    const { messages, parser } = collect();
    parser.push('event:del');
    parser.push('ta\nda');
    parser.push('ta:食堂\n\n');
    expect(messages).toEqual([{ event: 'delta', data: '食堂' }]);
  });

  it('同一事件的多行 data 用换行拼接（后端实测形态）', () => {
    const { messages, parser } = collect();
    parser.push('event:delta\ndata:：\ndata:\ndata:\n\nevent:delta\ndata:-\n\n');
    expect(messages).toEqual([
      { event: 'delta', data: '：\n\n' },
      { event: 'delta', data: '-' },
    ]);
  });

  it('兼容 CRLF 行尾', () => {
    const { messages, parser } = collect();
    parser.push('event:done\r\ndata:"8"\r\n\r\n');
    expect(messages).toEqual([{ event: 'done', data: '"8"' }]);
  });

  it('忽略注释（心跳）行与无 data 的帧', () => {
    const { messages, parser } = collect();
    parser.push(': keepalive\n\n');
    parser.push('event:ping\n\n');
    parser.push('event:delta\ndata:x\n\n');
    expect(messages).toEqual([{ event: 'delta', data: 'x' }]);
  });

  it('end() 冲刷未以空行结尾的尾帧（后端 done 帧实测形态）', () => {
    const { messages, parser } = collect();
    parser.push('event:delta\ndata:好\n\n');
    parser.push('event:done\ndata:"8"');
    expect(messages).toHaveLength(1);
    parser.end();
    expect(messages).toEqual([
      { event: 'delta', data: '好' },
      { event: 'done', data: '"8"' },
    ]);
  });

  it('空 data 行保留为空串（与无 data 行区分）', () => {
    const { messages, parser } = collect();
    parser.push('event:delta\ndata:\n\n');
    expect(messages).toEqual([{ event: 'delta', data: '' }]);
  });

  it('无 event 字段的帧事件名为空串', () => {
    const { messages, parser } = collect();
    parser.push('data:裸数据\n\n');
    expect(messages).toEqual([{ event: '', data: '裸数据' }]);
  });

  it('忽略未知字段（id / retry）', () => {
    const { messages, parser } = collect();
    parser.push('id:42\nretry:3000\nevent:delta\ndata:x\n\n');
    expect(messages).toEqual([{ event: 'delta', data: 'x' }]);
  });
});
