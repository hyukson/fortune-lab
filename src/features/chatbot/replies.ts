// 담당: 김예진
// AI 운세 상담 — 답변 만들기
//
// 두 방식 모두 주제를 나누지 않고, 사용자가 쓴 고민에 맞춰 대화하듯 답합니다.
// ① AI 모드 (config.ts에 서버 주소가 있을 때)
//    고민과 테스트 결과(resultsToContext)를 서버(server/chatbot)로 보내면 Claude가 상담을 돌려줌
// ② 규칙 기반 모드 (서버 주소가 없거나, 서버에 문제가 생겼을 때 자동 대체)
//    ruleReply.ts가 situations.ts의 상황별 문장과 테스트 결과를 엮어서 답함
//
// [AI 사용 표시] 이 파일의 코드는 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

import { formatDate, todayString } from '../zodiac/fortune';
import { AI_TIMEOUT_MS, CHATBOT_API_URL } from './config';
import { KIND_LABELS, resultsToContext, type FortuneResult } from './resultStore';
import { crisisReply, ruleReply } from './ruleReply';
import { withSaju } from './saju';

/** AI 모드가 켜져 있는지 (화면 안내 문구용) */
export const AI_ENABLED = Boolean(CHATBOT_API_URL);

export type ChatMessage = {
  role: 'user' | 'bot';
  text: string;
  link?: { to: string; label: string }; // 답변 아래 바로가기 버튼
};

/** 처음 인사 — 불러온 결과에 따라 달라짐 */
export function greeting(results: FortuneResult[]): ChatMessage {
  if (results.length === 0) {
    return {
      role: 'bot',
      text: '안녕하세요, 운세연구소 상담봇이에요 🔮\n요즘 마음에 걸리는 일이 있다면 편하게 들려주세요. 테스트를 먼저 보고 오시면 그 결과도 함께 이야기할 수 있어요.',
    };
  }
  const names = results.map((r) => KIND_LABELS[r.kind]).join(', ');
  return {
    role: 'bot',
    text: `안녕하세요, 운세연구소 상담봇이에요 🔮\n${names} 결과를 잘 봤어요. 요즘 어떤 일이 마음에 걸리세요? 편하게 들려주세요.`,
  };
}

/** 서버가 보내 준 오류 안내 (예: 질문이 너무 많아요) — 규칙 기반으로 대체하지 않고 그대로 보여 줄 오류 */
class ServerNotice extends Error {}

/** ① AI 모드: 서버에 대화 + 테스트 결과를 보내고 답을 받음 */
async function askAI(history: ChatMessage[], results: FortuneResult[]): Promise<ChatMessage> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const res = await fetch(CHATBOT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: history.slice(-20).map(({ role, text }) => ({ role, text })), // 바로가기 버튼 정보는 빼고 보냄
        // 별자리 운세가 어느 날 것인지 비교할 수 있게 오늘 날짜도 보냄
        context: results.length > 0 ? `오늘 날짜: ${formatDate(todayString())}\n\n${resultsToContext(results)}` : '',
      }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
    if (res.ok && data.reply) return { role: 'bot', text: data.reply };
    // 질문이 너무 많거나 너무 긴 경우 등은 서버 안내를 그대로 보여 줌
    if ((res.status === 429 || res.status === 400) && data.error) throw new ServerNotice(data.error);
    throw new Error(data.error ?? `server ${res.status}`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 대화 목록 + 저장된 결과 → 다음 답변
 * 위급한 말은 가장 먼저 확인하고, AI 연결에 실패하면 규칙 기반 답변으로 자동 대체
 */
export async function getReply(history: ChatMessage[], testResults: FortuneResult[]): Promise<ChatMessage> {
  const crisis = crisisReply(history[history.length - 1]?.text ?? '');
  if (crisis) return crisis;

  // 별자리 운세에서 넣은 생년월일로 사주도 계산해서 함께 봄 (AI 모드에도 생년월일이 아니라 풀이만 보냄)
  const results = withSaju(testResults);

  if (AI_ENABLED) {
    try {
      return await askAI(history, results);
    } catch (e) {
      if (e instanceof ServerNotice) return { role: 'bot', text: e.message };
      console.warn('AI 상담 서버 연결 실패 → 규칙 기반 답변으로 대체', e);
      const reply = ruleReply(history, results);
      return { ...reply, text: `지금은 AI에 연결되지 않아서 준비된 답변으로 이야기해 드릴게요.\n\n${reply.text}` };
    }
  }
  return ruleReply(history, results);
}

/** 입력창 위 추천 질문 */
export function suggestions(results: FortuneResult[]): string[] {
  return results.length === 0
    ? ['요즘 너무 지쳐요', '친구랑 싸웠어요', '3월 5일생 오늘 운세는?']
    : ['친구랑 싸웠는데 화해할 수 있을까?', '이사 가도 괜찮을까?', '오늘 뭘 하면 좋을까?', '내 결과 종합해 줘'];
}
