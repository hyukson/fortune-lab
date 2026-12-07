// 담당: 김예진 (손금 담당 오예은님 코드의 결과를 "읽기만" 함)
// 손금 결과(PalmResult) → AI 운세 상담 결과 보관함 형식으로 변환해서 저장
// PalmPage.tsx에서 분석이 끝난 직후 savePalmResult(r)를 한 번 부름
//
// [AI 사용 표시] 이 파일의 코드는 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

import type { PalmResult } from '../../palm/analyzePalm';
import type { LineKey } from '../../palm/config';
import { HAND_TYPES } from '../../palm/handReading';
import { lineReading, typeTitle, type LineCategories } from '../../palm/reading';
import type { ScoreKey } from '../../palm/scores';
import { saveFortuneResult, type FortuneTopic } from '../resultStore';

// 손금의 운세 지표 → 상담 분야
const TOPIC_OF: Record<ScoreKey, FortuneTopic> = { love: 'love', money: 'money', health: 'health', work: 'career', social: 'social' };

/** 손금 점수(기본 50점에 특징별 점수를 더한 값) → 1~5 */
function toFive(value: number): number {
  if (value >= 85) return 5;
  if (value >= 70) return 4;
  if (value >= 60) return 3;
  if (value >= 50) return 2;
  return 1;
}

export function savePalmResult(result: PalmResult) {
  const cats: Partial<Record<LineKey, LineCategories>> = Object.fromEntries(
    result.lines.filter((l) => l.cats).map((l) => [l.key, l.cats!]),
  );
  if (Object.keys(cats).length === 0) return; // 손금을 하나도 못 찾았으면 저장하지 않음

  const reading = (key: LineKey) => (cats[key] ? lineReading(key, cats[key]!) : undefined);
  const hand = HAND_TYPES[result.handCats.type];
  const moneyReasons = result.scores.find((s) => s.key === 'money')?.reasons ?? [];

  saveFortuneResult({
    kind: 'palm',
    title: `${hand.name} · ${typeTitle(cats)}`,
    summary: hand.reading,
    topics: {
      love: reading('heart'), // 감정선
      career: reading('head'), // 두뇌선
      health: reading('life'), // 생명선
      social: hand.reading, // 손 모양
      money: moneyReasons.length > 0 ? `재물운에 도움이 되는 특징(${moneyReasons.join(', ')})이 있어요.` : undefined,
    },
    scores: Object.fromEntries(result.scores.map((s) => [TOPIC_OF[s.key], toFive(s.value)])),
  });
}
