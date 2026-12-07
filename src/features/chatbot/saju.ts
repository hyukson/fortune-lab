// 담당: 김예진
// 생년월일(양력)로 사주를 계산하고 쉬운 말로 풀이하는 파일
//
// ① 계산: 년주·월주·일주 (태어난 시간을 몰라서 시주는 제외)
//    - 년주는 1월 1일이 아니라 입춘, 월주는 절기를 기준으로 바뀜 → 태양의 위치(황경)를 계산해서 구함
//    - 일주는 60일마다 반복되는 순서를 율리우스일로 계산
//    - 절기가 바뀌는 날은 태어난 시간에 따라 달라질 수 있어 정오 기준으로 계산하고 안내 문장을 붙임
// ② 풀이: 태어난 날의 기운(일간)과 나머지 다섯 글자의 관계를 세어서 분야별로 나눔
//    - 전통 사주의 개념을 단순하게 만든 재미용 규칙이며, 전문 사주 풀이와 다를 수 있음
//
// [AI 사용 표시] 이 파일의 코드와 문장은 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

import { josa } from '../zodiac/messages';
import { loadLastBirth } from '../zodiac/storage';
import type { FortuneResult, FortuneTopic } from './resultStore';

export const STEMS = '갑을병정무기경신임계';
export const BRANCHES = '자축인묘진사오미신유술해';

// 다섯 기운: 0 나무, 1 불, 2 흙, 3 쇠, 4 물
const stemElement = (stem: number) => Math.floor(stem / 2);
const BRANCH_ELEMENT = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];

type Pillar = { stem: number; branch: number };
export type Saju = { year: Pillar; month: Pillar; day: Pillar; boundary: boolean };

const mod = (n: number, m: number) => ((n % m) + m) % m;
const rad = (deg: number) => (deg * Math.PI) / 180;
const toPillar = (index60: number): Pillar => ({ stem: index60 % 10, branch: index60 % 12 });
export const pillarName = (p: Pillar) => STEMS[p.stem] + BRANCHES[p.branch];

/** 한국 시각 → 태양의 황경(도). 오차 약 0.01도 = 시간으로 15분 정도 */
function sunLongitude(y: number, m: number, d: number, hourKst: number): number {
  const jd = Date.UTC(y, m - 1, d, hourKst - 9) / 86400_000 + 2440587.5;
  const n = jd - 2451545;
  const g = rad(357.528 + 0.9856003 * n);
  return mod(280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g), 360);
}

/** 입춘(황경 315도)부터 30도마다 한 달: 0 = 인월, 1 = 묘월 … 11 = 축월 */
const solarMonth = (longitude: number) => Math.floor(mod(longitude - 315, 360) / 30);

/** "2004-03-05" → 년주·월주·일주 */
export function getSaju(birth: string): Saju {
  const [y, m, d] = birth.split('-').map(Number);
  const month = solarMonth(sunLongitude(y, m, d, 12));

  // 1~2월에 태어났고 아직 입춘 전(자월·축월)이면 전년도 사주
  const sajuYear = m <= 2 && month >= 10 ? y - 1 : y;
  const year = toPillar(mod(sajuYear - 4, 60));

  // 월의 천간은 년의 천간에 따라 정해짐 (갑·기년의 첫 달은 병인월)
  const monthPillar = { stem: ((year.stem % 5) * 2 + 2 + month) % 10, branch: (month + 2) % 12 };

  const julianDay = Date.UTC(y, m - 1, d) / 86400_000 + 2440588; // 그날 정오의 율리우스일
  const boundary = solarMonth(sunLongitude(y, m, d, 0)) !== solarMonth(sunLongitude(y, m, d, 24));
  return { year, month: monthPillar, day: toPillar(mod(julianDay + 49, 60)), boundary };
}

// ---------------------------------------------------------------------------
// 풀이
// ---------------------------------------------------------------------------

/** 태어난 날의 천간 10가지 [비유, 성격] */
const NATURE: [string, string][] = [
  ['큰 나무', '곧고 책임감이 강해서 한번 정한 일을 꾸준히 밀고 나가는 편이에요.'],
  ['풀과 꽃', '부드럽고 적응을 잘해서 달라진 환경에서도 자기 자리를 찾아가는 편이에요.'],
  ['태양', '밝고 솔직해서 주변에 힘을 주고 먼저 나서는 편이에요.'],
  ['촛불', '따뜻하고 섬세해서 주변 사람을 세심하게 챙기는 편이에요.'],
  ['큰 산', '믿음직하고 차분해서 쉽게 흔들리지 않는 편이에요.'],
  ['기름진 밭', '현실적이고 꼼꼼해서 사람과 일을 차근차근 돌보는 편이에요.'],
  ['단단한 쇠', '결단력이 있어서 정해야 할 때 분명하게 정하는 편이에요.'],
  ['보석', '섬세하고 기준이 분명해서 무엇이든 깔끔하게 해내는 편이에요.'],
  ['넓은 바다', '생각이 넓고 자유로워서 새로운 것을 잘 받아들이는 편이에요.'],
  ['맑은 비', '조용히 깊게 생각하고 다른 사람의 마음을 잘 살피는 편이에요.'],
];

type Level = 0 | 1 | 2; // 약함 / 보통 / 강함
const SCORE_OF: Record<Level, number> = { 0: 2, 1: 3, 2: 4 };

const TEXT: Record<Exclude<FortuneTopic, 'love'>, [string, string, string]> = {
  money: [
    '돈을 크게 좇기보다 나가는 돈을 꼼꼼히 챙기는 게 잘 맞아요.',
    '돈을 다루는 힘이 무난해서 꾸준히 모으는 방법이 잘 맞아요.',
    '현실 감각이 있고 돈을 관리하는 힘이 좋은 편이에요.',
  ],
  career: [
    '정해진 틀을 따르기보다 나에게 맞는 방법을 찾으며 천천히 가는 게 좋아요.',
    '배우는 힘과 책임감이 무난해서 꾸준히 쌓아 가는 일이 잘 맞아요.',
    '배우는 힘과 책임감이 강해서 맡은 일을 잘 해내는 편이에요.',
  ],
  social: [
    '많은 사람과 어울리기보다 편한 사람 몇 명과 깊게 지내는 게 잘 맞아요.',
    '내 생각을 지키면서도 다른 사람과 무난하게 어울리는 편이에요.',
    '내 생각을 잘 표현하고 사람들과 어울리는 힘이 좋은 편이에요.',
  ],
  health: [
    '기운이 한쪽으로 몰린 편이라 일하고 쉬는 시간을 나눠 두는 게 좋아요.',
    '생활의 균형이 무난한 편이라 지금의 리듬을 지키는 게 좋아요.',
    '여러 기운이 고르게 있어서 생활의 균형을 잘 잡는 편이에요.',
  ],
};

/**
 * 배우자 자리(태어난 날의 지지)와 나의 관계 [점수, 풀이]
 * 0 나와 같은 기운, 1 내가 도와주는 기운, 2 내가 이끄는 기운, 3 나를 이끄는 기운, 4 나를 도와주는 기운
 */
const LOVE: [number, string][] = [
  [2, '연애할 때 둘 다 고집을 부리기 쉬워서, 서로 양보하는 연습이 필요해요.'],
  [4, '좋아하는 사람에게 마음을 잘 표현하고 챙겨 주는 편이에요.'],
  [3, '상대를 현실적으로 챙기고 관계를 적극적으로 이끌어 가는 편이에요.'],
  [3, '관계를 진지하게 생각하지만, 상대에게 너무 맞추지 않도록 신경 쓰면 좋아요.'],
  [4, '서로 기대고 힘이 되어 주는 편안한 관계가 잘 맞아요.'],
];

/**
 * 상담할 때 쓰는 결과 = 본 테스트 결과 + 생년월일로 계산한 사주
 * 별자리 운세 결과가 있을 때만 그때 넣은 생년월일을 사용 (결과를 지우면 사주도 함께 빠짐)
 */
export function withSaju(results: FortuneResult[]): FortuneResult[] {
  const birth = loadLastBirth();
  if (!results.some((r) => r.kind === 'zodiac') || !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return results;
  return [...results, makeSajuResult(birth)];
}

/** 생년월일 → 상담에서 쓰는 결과 형식. 생년월일 자체는 결과에 넣지 않음 */
export function makeSajuResult(birth: string): FortuneResult {
  const { year, month, day, boundary } = getSaju(birth);
  const me = stemElement(day.stem);
  const relation = (element: number) => mod(element - me, 5);

  // 나(태어난 날의 천간)를 뺀 다섯 글자의 기운
  const others = [
    stemElement(year.stem),
    BRANCH_ELEMENT[year.branch],
    stemElement(month.stem),
    BRANCH_ELEMENT[month.branch],
    BRANCH_ELEMENT[day.branch],
  ];
  const count = (...relations: number[]) => others.filter((e) => relations.includes(relation(e))).length;
  const kinds = new Set([me, ...others]).size; // 다섯 기운 중 몇 가지가 있는지

  const levels: Record<Exclude<FortuneTopic, 'love'>, Level> = {
    money: count(2) === 0 ? 0 : count(2) === 1 ? 1 : 2, // 재물의 기운 (평균 1개)
    career: count(3, 4) <= 1 ? 0 : count(3, 4) === 2 ? 1 : 2, // 일·배움의 기운 (평균 2개)
    social: count(0, 1) <= 1 ? 0 : count(0, 1) === 2 ? 1 : 2, // 나와 표현의 기운 (평균 2개)
    health: kinds <= 3 ? 0 : kinds === 4 ? 1 : 2, // 기운의 균형
  };
  const [loveScore, loveText] = LOVE[relation(BRANCH_ELEMENT[day.branch])];
  const [symbol, nature] = NATURE[day.stem];

  return {
    kind: 'saju',
    title: `${josa(symbol, '을/를')} 닮은 사주`,
    summary: boundary ? `${nature} 절기가 바뀌는 날에 태어나서, 태어난 시간에 따라 풀이가 조금 달라질 수 있어요.` : nature,
    topics: {
      love: loveText,
      money: TEXT.money[levels.money],
      career: TEXT.career[levels.career],
      health: TEXT.health[levels.health],
      social: TEXT.social[levels.social],
    },
    scores: {
      love: loveScore,
      money: SCORE_OF[levels.money],
      career: SCORE_OF[levels.career],
      health: SCORE_OF[levels.health],
      social: SCORE_OF[levels.social],
    },
  };
}
