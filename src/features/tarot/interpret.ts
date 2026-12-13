// 타로 해석 만들기: 카드 해석 데이터 + 주제·자리 문장 틀 + 종합 규칙 → 결과 문장
//
// 산출 방식 (AI가 운세를 "맞히는" 것이 아니라, 정해진 데이터와 규칙으로 문장을 조립합니다)
//   ① 주제별 카드 의미: readingLove / readingMoney / readingCareer.ts 에 카드마다 정·역방향으로 저장
//      (키워드는 주제와 상관없이 meaningsMajor.ts / meaningsMinor.ts 에서 가져옴)
//   ② 이야기 잇기: 과거 → 현재 → 미래 문장 앞에 "연결 말"을 붙임.
//      연결 말은 앞 카드와 지금 카드의 방향(정/역) 조합으로 정해짐 (예: 정→역이면 "하지만")
//   ③ 행동 제안: 미래 카드의 주제별 행동 문장 (칸 제목도 주제별: ACTION_TITLE)
//   ④ 종합 한 줄: 세 카드의 "주제별 짧은 말"(summaryWords.ts)로 "~에서 출발해 ~을 지나 ~로 나아가는 흐름"을 만들고,
//      카드 구성(역방향 수·메이저 수·슈트)에 따라 설명을 덧붙임
//   → 같은 카드·같은 방향·같은 주제면 항상 같은 결과가 나옵니다.
//
// [AI 사용 표시] 이 파일은 Claude(AI)의 도움을 받아 작성했습니다.

import { DECK, SUIT_NAMES, type Suit, type TarotCard } from './deck';
import { MAJOR_MEANINGS, type MeaningSide } from './meaningsMajor';
import { MINOR_MEANINGS } from './meaningsMinor';
import { CAREER } from './readingCareer';
import { LOVE } from './readingLove';
import { MONEY } from './readingMoney';
import { POSITION_LABELS, TOPIC_LABELS, type TarotSession, type Topic } from './storage';
import { SUMMARY_WORDS } from './summaryWords';

/** 주제별 해석 한 줄: [정방향 의미, 정방향 행동 제안, 역방향 의미, 역방향 행동 제안] */
export type TopicLine = [upMeaning: string, upAction: string, revMeaning: string, revAction: string];

/** 주제 → 78장 해석 데이터 */
const TOPIC_DATA: Record<Topic, TopicLine[]> = { love: LOVE, money: MONEY, career: CAREER };

/** 결과 화면에 보여 줄 카드 한 장의 해석 */
export type CardReading = {
  position: (typeof POSITION_LABELS)[number]; // '과거' | '현재' | '미래'
  card: TarotCard;
  reversed: boolean;
  keywords: string[];
  text: string; // 자리·주제에 맞춘 해석 문장
  action?: string; // 미래 자리에만 있는 행동 제안
};

/** 리딩 전체의 해석 결과 (다른 팀원 코드에서도 이 형식으로 가져다 쓸 수 있음) */
export type TarotReading = {
  topic: Topic;
  topicLabel: string;
  question: string;
  cards: CardReading[]; // [과거, 현재, 미래]
  summary: string; // 종합 한 줄
  notes: string[]; // 종합 한 줄 아래 덧붙이는 설명 1~2개
};

/**
 * 카드 id와 방향으로 해석 데이터 한 쪽(정 또는 역)을 꺼내는 함수
 * [AI 도움: Claude]
 */
export function getMeaning(cardId: number, reversed: boolean): MeaningSide {
  const c = DECK[cardId];
  const m = c.arcana === 'major' ? MAJOR_MEANINGS[c.number] : MINOR_MEANINGS[c.suit!][c.number - 1];
  return reversed ? m.rev : m.up;
}

/**
 * 주제 × 자리 문장 틀 9개. {c}는 연결 말, {m}은 카드의 주제별 의미 구절("~는")이 들어갑니다.
 * 예) 연애·현재 + 컵 3 정방향, 과거도 정방향
 *   → "그 흐름이 이어져 지금 연애는 친구들의 응원 속에 관계가 즐겁게 무르익는 흐름 속에 있어요."
 */
const TEMPLATES: Record<Topic, [string, string, string]> = {
  love: [
    '지난 연애와 관계에서는 {m} 시간을 지나왔어요.',
    '{c} 지금 연애는 {m} 흐름 속에 있어요.',
    '{c} 앞으로 마음의 흐름은 {m} 쪽으로 이어질 가능성이 커요.',
  ],
  money: [
    '지금까지 돈 문제에서는 {m} 시기를 지나왔어요.',
    '{c} 지금 금전 상황은 {m} 흐름 속에 있어요.',
    '{c} 앞으로 금전운은 {m} 쪽으로 흘러갈 가능성이 커요.',
  ],
  career: [
    '지금까지의 공부와 일에서는 {m} 시간을 지나왔어요.',
    '{c} 지금 진로는 {m} 흐름 속에 있어요.',
    '{c} 앞으로의 진로는 {m} 쪽으로 열릴 가능성이 커요.',
  ],
};

/**
 * 연결 말: [앞 카드 방향][지금 카드 방향] (0 = 정방향, 1 = 역방향)
 * - 현재 자리: 과거 → 현재가 어떻게 이어지는지
 * - 미래 자리: 현재 → 미래가 어떻게 이어지는지
 */
const LINK_NOW = [
  ['그 흐름이 이어져', '하지만'], // 과거 정 → 현재 정 / 역
  ['그 시기를 지나', '그 여운이 아직 남아'], // 과거 역 → 현재 정 / 역
];
const LINK_FUTURE = [
  ['이 기운이 계속된다면', '다만 방심하면'], // 현재 정 → 미래 정 / 역
  ['지금의 고비를 넘기면', '지금 상황을 돌보지 않으면'], // 현재 역 → 미래 정 / 역
];

/** 종합 한 줄 맨 앞에 붙는 주제 이름 (조사 포함) */
const TOPIC_WORD: Record<Topic, string> = { love: '연애는', money: '금전운은', career: '진로는' };

/** 행동 제안 칸의 주제별 제목 (결과 화면에서 사용) */
export const ACTION_TITLE: Record<Topic, string> = {
  love: '좋은 관계를 위해 이렇게 해 보세요',
  money: '돈의 흐름을 위해 이렇게 해 보세요',
  career: '진로를 위해 이렇게 해 보세요',
};

/** 슈트별로 고민의 중심이 되는 주제 (같은 슈트가 2장 이상 나오면 종합에 덧붙임) */
const SUIT_THEME: Record<Suit, string> = {
  wands: '열정과 행동',
  cups: '감정과 관계',
  swords: '생각과 결정',
  pentacles: '돈과 현실',
};

/**
 * 단어 끝 글자에 받침이 있는지에 따라 "으로/로"를 골라 주는 함수
 * (받침이 없거나 'ㄹ' 받침이면 "로", 그 외 받침이면 "으로")
 * [AI 도움: Claude]
 */
function withRo(word: string): string {
  const jong = finalConsonant(word);
  return jong === 0 || jong === 8 ? `${word}로` : `${word}으로`;
}

/** 받침이 있으면 "을", 없으면 "를" */
function withEul(word: string): string {
  return finalConsonant(word) === 0 ? `${word}를` : `${word}을`;
}

/** 마지막 글자의 받침 번호 (0 = 받침 없음, 8 = ㄹ). 한글이 아니면 0 */
function finalConsonant(word: string): number {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code < 0 || code > 11171 ? 0 : code % 28;
}

/**
 * 세 카드를 모두 반영한 종합 한 줄 + 덧붙임 설명을 만드는 함수
 * - 한 줄: "{주제}는 {과거 말}에서 출발해 {현재 말}을 지나, {미래 말}로 나아가는 흐름이에요." (말은 주제별, summaryWords.ts)
 * - 설명(최대 2개): 메이저 2장 이상 / 같은 슈트 2장 이상 / 역방향 개수 / 미래 카드 방향 순으로 골라 붙임
 * [AI 도움: Claude] 규칙 설계·작성
 */
function buildSummary(topic: Topic, ids: number[], reversed: boolean[], sides: MeaningSide[]) {
  // 세 카드의 "주제별 짧은 말" (summaryWords.ts). 예: 소드 3 정방향 → 금전 "돈 문제로 받은 상처"
  // 앞에서 이미 쓴 말과 겹치면(예: "무너진 균형 … 무너진 균형") 그 카드의 기본 키워드 중 안 쓴 것으로 바꿈
  const used: string[] = [];
  const [past, now, future] = ids.map((id, k) => {
    const [up, rev] = SUMMARY_WORDS[topic][id];
    const own = reversed[k] ? rev : up;
    const word = !used.includes(own) ? own : (sides[k].keywords.find((w) => !used.includes(w)) ?? own);
    used.push(word);
    return word;
  });
  const summary = `${TOPIC_WORD[topic]} ${past}에서 출발해 ${withEul(now)} 지나, ${withRo(future)} 나아가는 흐름이에요.`;

  const notes: string[] = [];
  const cards = ids.map((id) => DECK[id]);
  const majors = cards.filter((c) => c.arcana === 'major').length;
  const revCount = reversed.filter(Boolean).length;

  // ① 메이저 아르카나가 많으면 "큰 흐름"
  if (majors >= 2) notes.push(`메이저 아르카나가 ${majors}장 나와, 삶에서 중요한 흐름이 움직이는 시기예요.`);

  // ② 같은 슈트가 2장 이상이면 그 슈트의 주제가 고민의 중심
  const suitCount = new Map<Suit, number>();
  for (const c of cards) if (c.suit) suitCount.set(c.suit, (suitCount.get(c.suit) ?? 0) + 1);
  for (const [suit, n] of suitCount) {
    if (n >= 2) notes.push(`${SUIT_NAMES[suit][0]} 카드가 ${n}장이라, 이번 고민은 '${SUIT_THEME[suit]}'에 무게가 실려 있어요.`);
  }

  // ③ 역방향 개수
  if (revCount >= 2) notes.push('역방향 카드가 많아, 서두르기보다 멈춰서 점검하고 정리하면 좋은 때예요.');
  else if (revCount === 0) notes.push('세 장 모두 정방향이라 전체 흐름이 순조로운 편이에요.');

  // ④ 미래 카드 방향
  notes.push(
    reversed[2]
      ? '미래 카드가 역방향이지만, 아래 행동 제안을 실천하면 흐름을 충분히 바꿀 수 있어요.'
      : '미래 카드가 정방향이라 지금처럼 나아가면 밝은 쪽으로 이어질 가능성이 커요.',
  );

  return { summary, notes: notes.slice(0, 2) };
}

/**
 * 세션(고른 카드 3장 + 정역방향 + 주제)으로 리딩 전체의 해석을 만드는 함수.
 * 3장을 다 고르지 않았으면 null을 돌려줍니다.
 * [AI 도움: Claude]
 */
export function interpretReading(session: TarotSession): TarotReading | null {
  if (session.picked.length < 3 || session.reversed.length === 0) return null;
  const ids = session.picked.slice(0, 3);
  const reversed = ids.map((id) => session.reversed[id]);
  const sides = ids.map((id, k) => getMeaning(id, reversed[k])); // 키워드용
  const lines = ids.map((id) => TOPIC_DATA[session.topic][id]); // 주제별 의미·행동
  const templates = TEMPLATES[session.topic];
  const dir = reversed.map((r) => (r ? 1 : 0));

  // 자리별 연결 말 (과거는 첫 문장이라 없음)
  const links = ['', LINK_NOW[dir[0]][dir[1]], LINK_FUTURE[dir[1]][dir[2]]];

  const cards: CardReading[] = ids.map((id, k) => {
    const [upM, upA, revM, revA] = lines[k];
    return {
      position: POSITION_LABELS[k],
      card: DECK[id],
      reversed: reversed[k],
      keywords: sides[k].keywords,
      text: templates[k].replace('{c}', links[k]).replace('{m}', reversed[k] ? revM : upM),
      action: k === 2 ? (reversed[k] ? revA : upA) : undefined,
    };
  });

  return {
    topic: session.topic,
    topicLabel: TOPIC_LABELS[session.topic],
    question: session.question,
    cards,
    ...buildSummary(session.topic, ids, reversed, sides),
  };
}
