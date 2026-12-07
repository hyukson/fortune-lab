// 담당: 김예진
// 고민이 단기적인 일인지 장기적인 일인지, 어느 날의 별자리 운세를 봐야 하는지 판단하는 파일
//
//  ① 고민마다 기본값이 있음 (situations.ts의 span)
//       short = 지금 생긴 일 / long = 오래 두고 볼 일 / dated = 시험·면접·여행처럼 날짜를 알아야 하는 일
//       big = 이사·진로처럼 영향이 오래가는 큰 결정
//  ② 사용자가 쓴 말에 따라 바뀜: "어제", "내일" → 단기, "몇 년째", "맨날" → 장기 (둘 다 있으면 장기)
//       단, big은 "오늘 계약해도 될까?"라고 물어도 항상 장기로 봄
//  ③ "내일", "12월 3일"처럼 날짜를 말하면 그날의 별자리 운세를 봄
//
// ⚠️ 정해진 단어로 판단하므로, 여기에 없는 표현은 고민의 기본값을 따릅니다.
//
// [AI 사용 표시] 이 파일의 코드는 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

import { todayString } from '../zodiac/fortune';

export type Span = 'short' | 'long' | 'dated' | 'big';

export type Timing = {
  span: 'short' | 'long';
  date: string | null; // 별자리 운세를 볼 날짜 (YYYY-MM-DD). 정확한 날짜를 모르면 null
  askDate: boolean; // 날짜를 물어봐야 하는지 (날짜를 모르는 시험·면접·여행)
  zodiacName: string; // "오늘 별자리 운세", "내일 별자리 운세", "12월 3일 별자리 운세"
};

const LONG = /몇\s*(년|달|개월)|\d+\s*(년|달|개월)\s*(째|동안|넘게)|오래|오랫동안|평생|장기|매번|항상|맨날|매일|반복|계속\s*(싸|다투|이래|이러|그래|그러)|앞으로\s*(계속|쭉)/;
const SHORT = /오늘|내일|모레|어제|방금|아까|며칠|이번\s*주|다음\s*주|주말|\d+\s*월\s*\d+\s*일|싸웠|다퉜|혼났/;

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(y, m - 1, d + days);
  return [next.getFullYear(), String(next.getMonth() + 1).padStart(2, '0'), String(next.getDate()).padStart(2, '0')].join('-');
}

/** 한 문장에서 말한 날짜를 찾음. 날짜 이야기가 없으면 undefined, 정확한 날짜를 알 수 없으면 null */
function findDate(text: string, today: string): string | null | undefined {
  if (/모레/.test(text)) return addDays(today, 2);
  if (/내일/.test(text)) return addDays(today, 1);

  const m = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (m) {
    const [month, day] = [Number(m[1]), Number(m[2])];
    const year = Number(today.slice(0, 4));
    const make = (y: number) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const date = make(year);
    if (addDays(date, 0) !== date) return undefined; // 2월 30일처럼 없는 날짜
    if (date >= today) return date;
    // 이미 지난 날짜: 반년보다 오래됐으면 내년(11월에 말한 "1월 5일"), 아니면 지난 일이므로 오늘 운세를 봄
    return date < addDays(today, -183) ? make(year + 1) : today;
  }
  if (/주말|다음\s*주/.test(text)) return null;
  if (/오늘|어제|방금|아까/.test(text)) return today;
  return undefined;
}

/** 같은 고민으로 나눈 말들을 차례로 보고 판단 (나중에 한 말이 우선) */
export function readTiming(base: Span, texts: string[]): Timing {
  const today = todayString();
  let span: 'short' | 'long' = base === 'short' ? 'short' : 'long';
  let date: string | null = today;
  let timeKnown = false; // 날짜나 기간을 말했는지

  for (const text of texts) {
    if (base !== 'big') {
      if (LONG.test(text) || SHORT.test(text)) timeKnown = true;
      if (LONG.test(text)) span = 'long';
      else if (SHORT.test(text)) span = 'short';
    }
    const found = findDate(text, today);
    if (found !== undefined) date = found;
  }
  // 오래 두고 볼 일은 특정한 날이 아니라 오늘 운세를 조금만 참고
  if (span === 'long') date = today;

  let day = '오늘';
  if (date && date !== today) {
    const [, m, d] = date.split('-').map(Number);
    day = date === addDays(today, 1) ? '내일' : date === addDays(today, 2) ? '모레' : `${m}월 ${d}일`;
  }
  return { span, date, askDate: base === 'dated' && !timeKnown, zodiacName: `${day} 별자리 운세` };
}
