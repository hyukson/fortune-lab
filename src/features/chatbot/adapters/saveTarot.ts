// 담당: 김예진 (타로 담당 장진영님 코드의 결과를 "읽기만" 함)
// 타로 세션(3장 모두 뒤집은 상태) → AI 운세 상담 결과 보관함 형식으로 변환해서 저장
// TarotPage.tsx의 onChange에서 phase가 'done'이 되면 saveTarotResult(next)를 부름
//
// 해석 문장은 타로의 interpretReading()(tarot/interpret.ts)이 만든 것을 그대로 씁니다.
//   - summary: 세 장을 모두 반영한 종합 한 줄 + 덧붙임 설명
//   - topics[고른 주제]: 미래 카드 해석 + 행동 제안
// (수정: 장진영 — 해석 데이터가 생겨서 임시 문장을 실제 해석으로 교체)
//
// [AI 사용 표시] 이 파일은 Claude(AI)의 도움을 받아 작성했습니다.

import { interpretReading } from '../../tarot/interpret';
import type { TarotSession, Topic } from '../../tarot/storage';
import { saveFortuneResult, type FortuneTopic } from '../resultStore';

const TOPIC_OF: Record<Topic, FortuneTopic> = { love: 'love', money: 'money', career: 'career' };

export function saveTarotResult(s: TarotSession) {
  if (s.phase !== 'done') return;
  const r = interpretReading(s);
  if (!r) return;

  const dir = (reversed: boolean) => (reversed ? '역' : '정');
  const future = r.cards[2];

  saveFortuneResult({
    kind: 'tarot',
    // 예) "연애 리딩 · 과거 바보(정) / 현재 컵 5(역) / 미래 펜타클 왕(정)"
    title: `${r.topicLabel} 리딩 · ${r.cards.map((c) => `${c.position} ${c.card.nameKo}(${dir(c.reversed)})`).join(' / ')}`,
    summary: [r.summary, ...r.notes].join(' '),
    topics: {
      [TOPIC_OF[r.topic]]: `${future.text}${future.action ? ` 이렇게 해 보세요: ${future.action}` : ''}`,
    },
    // 상담에서 괜찮은지 판단할 때 사용 (역방향 없음 4 / 1장 3 / 2장 이상 2)
    flow: Math.max(2, 4 - r.cards.filter((c) => c.reversed).length),
  });
}
