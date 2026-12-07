// 담당: 김예진
// 불러온 테스트 결과로 "그래서 괜찮은지"를 판단하는 파일 — 상담의 근거가 되는 부분
//
// 무엇을 보고 판단하나?
//  - 손금 2, 관상 2, 사주 1 + 타로 + 별자리
//  - 타로는 모든 고민에 반영 (오늘 질문 제외)
//      고민과 같은 주제로 뽑았으면 2, 다른 주제로 뽑았으면 전체 분위기만 1
//      다른 주제의 타로만 있을 때는 그것만으로 판단하지 않음
//  - 별자리는 하루 운세라서 고민에 따라 비중이 다름 (단기·장기 판단은 timing.ts)
//      단기(친구와 싸움, 고백 등): 3 = 전체의 약 1/3 / 장기(연애운, 돈 관리 등)와 큰 결정(이사, 진로): 0.5 = 10% 미만
//      (손금·관상·사주가 모두 있을 때 기준. 없는 결과가 있으면 나머지의 비율이 커짐)
//      말한 날짜의 별자리 운세가 없으면 다른 날의 운세로 대신하지 않음
//  - "오늘 뭐 하면 좋을까?" 같은 오늘 질문: 오늘 본 별자리 운세만 사용
//  - 여러 분야를 함께 보는 고민(예: 이사 = 돈 관리 + 생활 리듬 + 새 환경 적응)은 분야마다 따로 반영
//
// 판단 기준 (1~5점, 화면에는 점수를 보여 주지 않고 쉬운 말로만 설명)
//  각 결과를 좋음(3.5 이상) / 보통(2.5 이상) / 조심(2.5 미만)으로 나누고, 같은 쪽끼리 비중을 더함
//  → 비중의 합이 가장 큰 쪽이 결론 (결과가 엇갈려도 비중이 큰 쪽을 따름)
//  비중이 같으면: 좋음과 조심이 맞설 때는 보통, 그 밖에는 가중 평균으로 정함
//  답변에서는 결과를 하나씩 나열하지 않고, 결론 한 문장 + 이유 한 문단으로 종합해서 말함
//
// 정해진 규칙으로 만드는 재미용 풀이이며, 실제 미래를 예측하지 않습니다.
//
// [AI 사용 표시] 이 파일의 코드와 문장은 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

import { formatDate, todayString } from '../zodiac/fortune';
import { TOPIC_LABELS, type FortuneKind, type FortuneResult, type FortuneTopic } from './resultStore';
import type { Span, Timing } from './timing';

/** 이어지는 질문에서 어떤 종류의 조언을 할지 */
export type Guide = 'love' | 'relation' | 'money' | 'career' | 'health' | 'care' | 'general';
export type Answer = 'good' | 'normal' | 'careful';

/** 고민마다 결과의 무엇을 보고, 뭐라고 답할지 (situations.ts에서 사용) */
export type FortuneRule = {
  topics: FortuneTopic[]; // 손금·관상·사주에서 볼 분야
  span: Span; // 단기·장기·큰 결정
  guide: Guide;
  verdict: [string, string, string]; // 결론 [좋음, 보통, 조심] — "손금, 관상, 사주를 모두 종합하면, ___"에 들어감
  look?: string[]; // 여러 분야를 볼 때 쉬운 이름 (topics와 같은 순서)
  today?: boolean; // 오늘에 관한 질문 → 별자리 운세만 사용
};

export type Judgement = {
  answer: Answer;
  used: FortuneKind[]; // 실제로 판단에 쓴 테스트
  lead: FortuneKind[]; // 결론과 같은 쪽으로 나온 테스트 (비중이 큰 순서)
  differ: string; // 결과가 대체로 어땠는지, 엇갈렸다면 어느 쪽을 더 반영했는지
  details: string; // 여러 분야를 볼 때 좋은 점과 챙길 점 (아니면 빈 문자열)
  timing: Timing;
  tarotText: string; // 타로의 전체 분위기 설명 (타로를 판단에 쓰지 않았으면 빈 문자열)
  zodiacText: string; // 단기 고민에서 보여 줄 별자리 설명
  zodiac: 'main' | 'little' | 'none'; // 별자리를 얼마나 봤는지 (little이면 used에는 넣지 않음)
};

const GOOD = 3.5;
const CAREFUL = 2.5;
const WEIGHT = { palm: 2, face: 2, saju: 1 };
const TAROT_WEIGHT = { same: 2, other: 1 }; // 고민과 같은 주제 / 다른 주제로 뽑은 타로
const ZODIAC_WEIGHT = { short: 3, long: 0.5 };
const PERSONAL = ['palm', 'face', 'saju'] as const; // 하루 운세가 아닌, 그 사람에 대한 결과

const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const weightedAverage = (list: { value: number; weight: number }[]) =>
  list.reduce((sum, x) => sum + x.value * x.weight, 0) / list.reduce((sum, x) => sum + x.weight, 0);
const toAnswer = (n: number): Answer => (n >= GOOD ? 'good' : n >= CAREFUL ? 'normal' : 'careful');
const pickByAnswer = <T,>(list: [T, T, T], answer: Answer): T => list[answer === 'good' ? 0 : answer === 'normal' ? 1 : 2];
const find = (results: FortuneResult[], kind: FortuneKind) => results.find((r) => r.kind === kind);
const isNumber = (n: number | undefined): n is number => typeof n === 'number';

const split = (text: string) => (text.match(/[^.!?]+[.!?]*/g) ?? [text]).map((s) => s.trim()).filter(Boolean);

/** 어려운 타로 용어가 들어간 문장은 빼고 보여 줌 */
export const plain = (text: string) => split(text).filter((s) => !/아르카나|정방향|역방향/.test(s)).join(' ');
export const plainTitle = (title: string) => title.replace(/\((정|역)(방향)?\)/g, '');

/** 그 날짜의 별자리 운세만 돌려줌 (다른 날의 운세로 대신하지 않음) */
function zodiacOn(date: string | null, results: FortuneResult[]): FortuneResult | undefined {
  const z = find(results, 'zodiac');
  return date && z?.title.includes(`${formatDate(date)} `) ? z : undefined;
}

/** 타로 풀이를 그대로 인용해도 되는지: 한 분야를 보는 고민이고, 같은 주제로 뽑았을 때 */
const canQuoteTarot = (rule: FortuneRule, results: FortuneResult[]) =>
  rule.topics.length === 1 && Boolean(find(results, 'tarot')?.topics?.[rule.topics[0]]);

/** 카드 방향으로 본 분위기 (4 좋음 / 3 보통 / 2 조심). flow가 없던 예전 결과는 저장된 글에서 역방향 카드를 셈 */
function tarotFlow(r: FortuneResult): number | undefined {
  if (isNumber(r.flow)) return r.flow;
  // 제목에 자리 이름이 있으면 제목에, 없으면(가장 예전 형식) 요약에 카드 방향이 적혀 있음
  const text = r.title.includes('과거') ? r.title : r.summary;
  if (!text.includes('과거')) return undefined; // 카드 방향을 알 수 없는 결과
  return Math.max(2, 4 - (text.match(/\(역/g) ?? []).length);
}

/** 타로의 전체 분위기를 쉬운 말로 (풀이를 그대로 인용하지 않을 때) */
function describeTarot(r: FortuneResult, same: boolean, answer: Answer): string {
  const topic = r.title.replace('[예시] ', '').split(' 리딩')[0];
  const mood = pickByAnswer(['좋은 편이에요', '무난한 편이에요', '조금 조심하는 게 좋은 편이에요'], answer);
  return same ? `${topic} 주제로 뽑은 타로 카드도 ${mood}.` : `타로 카드의 전체 분위기도 ${mood}.`;
}

/**
 * 여러 결과를 하나의 결론으로: 좋음·보통·조심 세 쪽으로 나누고 같은 쪽끼리 비중을 더해서 가장 큰 쪽을 고름
 * 비중이 같은 쪽이 둘 이상이면, 좋음과 조심이 맞설 때는 보통, 그 밖에는 가중 평균으로 정함
 */
function decide(parts: { value: number; weight: number }[]): { answer: Answer; tie: boolean; conflict: boolean } {
  const weightOf = (a: Answer) => parts.filter((p) => toAnswer(p.value) === a).reduce((sum, p) => sum + p.weight, 0);
  const weights: Record<Answer, number> = { good: weightOf('good'), normal: weightOf('normal'), careful: weightOf('careful') };
  const best = Math.max(weights.good, weights.normal, weights.careful);
  const top = (['good', 'normal', 'careful'] as Answer[]).filter((a) => weights[a] === best);
  const answer: Answer =
    top.length === 1 ? top[0] : top.includes('good') && top.includes('careful') ? 'normal' : toAnswer(weightedAverage(parts));
  return { answer, tie: top.length > 1, conflict: weights.good > 0 && weights.careful > 0 };
}

/** 결과로 판단. 판단할 결과가 없으면 null (지어내지 않음) */
export function judge(rule: FortuneRule, results: FortuneResult[], timing: Timing): Judgement | null {
  const zodiacScores = zodiacOn(rule.today ? todayString() : timing.date, results)?.scores;
  const allZodiac = Object.values(zodiacScores ?? {}).filter(isNumber);
  if (rule.today) {
    return allZodiac.length > 0 ? { answer: toAnswer(average(allZodiac)), used: ['zodiac'], lead: ['zodiac'], differ: '', details: '', timing, tarotText: '', zodiacText: '', zodiac: 'main' } : null;
  }

  const parts: { kind: FortuneKind; value: number; weight: number }[] = [];
  for (const kind of PERSONAL) {
    const scores = rule.topics.map((t) => find(results, kind)?.scores?.[t]).filter(isNumber);
    // 여러 분야를 보는 고민(이사 등)은 분야마다 따로 반영 (먼저 평균을 내면 점수 차이가 줄어 대부분 "보통"이 됨)
    for (const value of scores) parts.push({ kind, value, weight: WEIGHT[kind] / scores.length });
  }
  // 타로: 같은 주제면 크게, 다른 주제면 전체 분위기만 (다른 주제의 타로만으로는 판단하지 않음)
  const tarot = find(results, 'tarot');
  const flow = tarot && tarotFlow(tarot);
  const sameTarot = rule.topics.some((t) => tarot?.topics?.[t]);
  const hasOther = parts.length > 0 || (timing.span === 'short' && allZodiac.length > 0);
  const useTarot = isNumber(flow) && (sameTarot || hasOther);
  if (useTarot) parts.push({ kind: 'tarot', value: flow, weight: sameTarot ? TAROT_WEIGHT.same : TAROT_WEIGHT.other });

  // 별자리: 같은 분야의 운, 없으면(대인운) 그날의 전체 운
  const short = timing.span === 'short';
  const sameTopic = rule.topics.map((t) => zodiacScores?.[t]).filter(isNumber);
  const zodiacValues = sameTopic.length > 0 ? sameTopic : allZodiac;
  const useZodiac = zodiacValues.length > 0 && (short || parts.length > 0); // 장기 고민은 별자리만으로 판단하지 않음
  const zodiacPart = { kind: 'zodiac' as const, value: useZodiac ? average(zodiacValues) : 0, weight: ZODIAC_WEIGHT[timing.span] };

  // 단기는 별자리를 맨 앞에서 설명하고, 장기는 계산에만 조금 반영
  const shown = useZodiac && short ? [zodiacPart, ...parts] : parts;
  const all = useZodiac ? [...parts, zodiacPart] : parts;
  if (all.length === 0) return null;

  const { answer } = decide(all);
  // 결론과 같은 쪽으로 나온 테스트 (비중이 큰 순서, 같은 테스트는 한 번만)
  const weightOfKind = (kind: FortuneKind) => all.filter((p) => p.kind === kind && toAnswer(p.value) === answer).reduce((s, p) => s + p.weight, 0);
  const winners = [...new Set(shown.filter((p) => toAnswer(p.value) === answer).map((p) => p.kind))].sort((a, b) => weightOfKind(b) - weightOfKind(a));
  // "보통"이면 좋은 쪽과 조심할 쪽 중 어디에 더 가까운지 한마디 (같은 "보통"이라도 결과에 따라 말이 달라짐)
  const mean = weightedAverage(all);
  const lean =
    answer !== 'normal' ? '' : mean >= 3.15 ? '그래도 좋은 쪽에 조금 더 가까워요.' : mean <= 2.85 ? '조심하는 쪽에 조금 더 가까우니 서두르지는 마세요.' : '';

  return {
    answer,
    used: [...new Set(shown.map((p) => p.kind))],
    lead: winners,
    differ: lean,
    details: explainDetails(rule, results),
    timing,
    tarotText: tarot && useTarot ? describeTarot(tarot, sameTarot, toAnswer(flow)) : '',
    zodiacText: useZodiac && short ? describeZodiac(rule, results, timing, toAnswer(zodiacPart.value)) : '',
    zodiac: !useZodiac ? 'none' : short ? 'main' : 'little',
  };
}

/** 같은 분야의 풀이가 있으면 인용하고, 없으면(친구 관계 등) 상관없는 문장 대신 그날 운이 어떤지만 말함 */
function describeZodiac(rule: FortuneRule, results: FortuneResult[], timing: Timing, answer: Answer): string {
  // 판단 과정을 설명하지 않고 그날의 운을 바로 말함: "오늘은 ~", "내일은 ~"
  const day = timing.zodiacName.replace(' 별자리 운세', '');
  const topicLabel = `${day}${day === '모레' ? '는' : '은'}`;
  const text = rule.look ? undefined : zodiacOn(timing.date, results)?.topics?.[rule.topics[0]];
  if (text) return `${topicLabel} ${split(text)[0]}`;
  return `${topicLabel} ${pickByAnswer(['운이 전체적으로 좋은 날이에요.', '운이 무난한 날이에요.', '조금 조심하며 보내면 좋은 날이에요.'], answer)}`;
}

/** 여러 분야를 볼 때: 좋게 나온 것과 더 챙길 것을 쉬운 말로 */
function explainDetails(rule: FortuneRule, results: FortuneResult[]): string {
  if (!rule.look) return '';
  const strong: string[] = [];
  const weak: string[] = [];
  let mixed = false; // 결과끼리 좋음과 조심으로 엇갈린 분야가 있는지
  rule.topics.forEach((topic, i) => {
    const parts = PERSONAL.flatMap((kind) => {
      const value = find(results, kind)?.scores?.[topic];
      return isNumber(value) ? [{ value, weight: WEIGHT[kind] }] : [];
    });
    if (parts.length === 0) return;
    const { answer, conflict } = decide(parts); // 결론과 같은 방식 (엇갈리면 비중이 큰 쪽)
    if (conflict) mixed = true;
    if (answer === 'good') strong.push(rule.look![i]);
    if (answer === 'careful') weak.push(rule.look![i]);
  });
  // 끊기지 않게 한 문장으로 이어서 말함
  const join = (list: string[]) => (list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')}, ${list[list.length - 1]}`);
  if (strong.length === 0 && weak.length === 0 && mixed) return '좋은 점과 아쉬운 점이 섞여 있으니, 하나씩 따져 보고 정해도 늦지 않아요.';
  if (strong.length === 0 && weak.length === 0) return '크게 걸리는 부분 없이 고르게 나와서, 차근차근 준비하면 무리 없이 해낼 수 있을 거예요.';
  if (strong.length === rule.topics.length) return `${join(strong)} 모두 좋게 나와서, 새로 시작해도 금방 자리를 잡을 수 있을 거예요.`;
  if (weak.length === rule.topics.length) return `${join(weak)} 모두 아직은 조금 약하게 나와서, 하나씩 미리 챙겨 두면 훨씬 마음이 놓일 거예요.`;
  if (strong.length > 0 && weak.length > 0) return `${join(strong)} 쪽은 좋게 나와서 든든하지만, ${join(weak)} 쪽은 조금 약하게 나왔으니 이 부분만 더 챙겨 주세요.`;
  if (strong.length > 0) return `특히 ${join(strong)} 쪽이 좋게 나와서 든든해요.`;
  return `다만 ${join(weak)} 쪽은 조금 약하게 나왔으니 이 부분을 더 챙겨 주세요.`;
}

const NAMES: Record<FortuneKind, string> = { palm: '손금', face: '관상', saju: '사주', tarot: '타로', zodiac: '별자리 운세' };
const nameOf = (kind: FortuneKind, zodiacName: string) => (kind === 'zodiac' ? zodiacName : NAMES[kind]);

/** 테스트 이름들 + 조사: ['손금', '관상'] + '을/를' → "손금과 관상을" */
function withParticle(kinds: FortuneKind[], pair: '을/를' | '은/는' | '이/가', zodiacName = NAMES.zodiac): string {
  const endsWithConsonant = (k: FortuneKind) => k === 'palm' || k === 'face'; // 손금, 관상
  const last = kinds[kinds.length - 1];
  const [a, b] = pair.split('/');
  const front =
    kinds.length === 1
      ? ''
      : kinds.length === 2
        ? `${nameOf(kinds[0], zodiacName)}${endsWithConsonant(kinds[0]) ? '과' : '와'} `
        : `${kinds.slice(0, -1).map((k) => nameOf(k, zodiacName)).join(', ')}, `;
  return `${front}${nameOf(last, zodiacName)}${endsWithConsonant(last) ? a : b}`;
}

/** 결론 한 문장: "손금, 관상, 사주, 타로를 모두 종합하면, 이사해도 괜찮아 보여요." */
export function sayVerdict(rule: FortuneRule, j: Judgement): string {
  const how = j.used.length > 1 ? '모두 종합하면' : '보면';
  return `${withParticle(j.used, '을/를', j.timing.zodiacName)} ${how}, ${pickByAnswer(rule.verdict, j.answer)}`;
}

/** 판단에 쓴 테스트의 풀이 문장들 */
function linesOf(rule: FortuneRule, results: FortuneResult[], j: Judgement): { kind: FortuneKind; text: string }[] {
  return j.used.flatMap((kind) => {
    if (kind === 'zodiac' && !rule.today) return []; // 단기 고민의 별자리는 zodiacText로 따로 설명
    if (kind === 'tarot' && !canQuoteTarot(rule, results)) return []; // 타로의 전체 분위기는 tarotText로 따로 설명
    const r = find(results, kind)!;
    // 오늘 질문은 전체 풀이를, 여러 분야를 보는 고민은 그 분야들의 풀이를, 나머지는 그 분야의 풀이를 사용
    if (rule.look && !rule.today) {
      return rule.topics.flatMap((t) => split(plain(r.topics?.[t] ?? ''))).map((line) => ({ kind, text: line.replace(/\.$/, '') }));
    }
    const text = rule.today ? r.summary : (r.topics?.[rule.topics[0]] ?? r.summary);
    return split(plain(text)).map((line) => ({ kind, text: line.replace(/\.$/, '') }));
  });
}

const QUOTE_ENDINGS = ['라고 나왔어요.', '라고 나와 있어요.', '라는 풀이가 있어요.', '라고 해요.'];

/** 별자리에 관해 사용자가 해 볼 수 있는 일만 안내 (별자리를 얼마나 반영했는지 같은 판단 과정은 말하지 않음) */
export function sayTiming(j: Judgement): string {
  if (j.timing.askDate) return '날짜를 알려 주시면 그날의 별자리 운세도 함께 볼게요.';
  if (j.zodiac !== 'none' || j.timing.span === 'long') return '';
  return j.timing.date
    ? `${j.timing.zodiacName.replace(' 별자리 운세', '')}의 별자리 운세도 보고 오시면 더 정확하게 봐 드릴게요.`
    : '정확한 날짜를 알려 주시고 그날의 별자리 운세를 보고 오시면 함께 봐 드릴게요.';
}

/**
 * 결론 뒤의 풀이 한 문단: 판단 과정은 말하지 않고, 결과에 나온 내용을 내 이야기처럼 이어서 말함
 * (오늘·그날의 운) → 결론과 같은 쪽 결과의 풀이 두 문장 → "보통"이면 어느 쪽에 가까운지 → 분야별 좋은 점과 챙길 점 → 안내
 */
export function sayReason(rule: FortuneRule, results: FortuneResult[], j: Judgement): string {
  const lines = linesOf(rule, results, j);
  // 결론과 같은 쪽으로 나온 결과 하나에서만 이어진 문장을 최대 두 개 가져옴
  // (여러 결과에서 한 문장씩 섞으면 서로 이어지지 않아 끊겨 읽힘)
  // 여러 분야를 보는 고민은 분야별로 어땠는지를 한 문장으로 말하므로 풀이를 따로 인용하지 않음
  const order: FortuneKind[] = rule.today ? ['zodiac'] : [...j.lead, ...j.used.filter((k) => !j.lead.includes(k))];
  const source = order.find((kind) => lines.some((l) => l.kind === kind));
  const quoted = rule.look
    ? ''
    : lines
        .filter((l) => l.kind === source)
        .slice(0, 2)
        .map((l) => (/[.!?]$/.test(l.text) ? l.text : `${l.text}.`))
        .join(' ');
  // 풀이가 결론 뒤에 갑자기 나오지 않게 앞뒤를 이어 줌
  const closing = pickByAnswer(
    ['이런 점이 이번 일에도 힘이 되어 줄 거예요.', '이 점을 잘 살리면 무난하게 풀어 갈 수 있을 거예요.', '이런 장점을 살려서, 서두르지 말고 천천히 풀어 가 보세요.'],
    j.answer,
  );
  const reading = !quoted ? '' : rule.today ? quoted : `결과를 보면 ${quoted} ${closing}`;
  // 손금과 관상 없이 봤다면 더 자세히 볼 수 있다고 안내
  const onlySide = !rule.today && !j.used.includes('palm') && !j.used.includes('face');
  const note = onlySide ? '손금과 관상도 보고 오시면 더 자세히 봐 드릴게요.' : '';
  const day = rule.today || j.zodiac !== 'main' ? '' : j.zodiacText;
  const tarotLine = rule.today || source === 'tarot' ? '' : j.tarotText;
  return [day, rule.today ? '' : j.differ, reading, j.details, tarotLine, rule.today ? '' : sayTiming(j), note].filter(Boolean).join(' ');
}

/** 분야별 조언 [좋음, 보통, 조심] — 결과에 따라 무엇을 하면 좋을지 */
const TIP: Record<FortuneTopic, [string, string, string]> = {
  money: [
    '돈 쪽은 잘 모으고 지키는 힘이 있어요. 미리 세운 예산 안에서만 움직이면 지금의 좋은 기운을 그대로 살릴 수 있어요.',
    '돈 쪽은 무난해요. 큰돈이 나가기 전에 한 달 동안 꼭 나가는 돈을 적어 두면 흔들릴 일이 줄어요.',
    '돈 쪽이 조금 약하게 나왔으니, 시작하기 전에 꼭 나갈 돈을 먼저 적어 보고 예상보다 조금 넉넉하게 여유 돈을 남겨 두세요.',
  ],
  health: [
    '몸과 생활 리듬이 좋은 편이라 바뀐 환경에도 금방 적응할 힘이 있어요. 지금처럼 잠자는 시간과 식사 습관만 지키면 충분해요.',
    '생활 리듬은 무난해요. 바쁜 때에도 잠자는 시간만은 일정하게 지켜 주세요.',
    '생활 리듬이 흔들리기 쉬운 편이에요. 큰 변화를 앞두고는 잠자는 시간과 식사 시간부터 일정하게 맞춰 두고, 일이 몰리는 날은 쉬는 시간을 미리 정해 두세요.',
  ],
  social: [
    '사람들과 잘 어울리고 도움을 받는 기운이 있어요. 혼자 끙끙대기보다 주변에 먼저 물어보고 도움을 청하면 생각보다 쉽게 풀려요.',
    '사람 관계는 무난해요. 처음부터 많이 친해지려 하기보다 인사와 짧은 대화부터 쌓아 가면 충분해요.',
    '새로운 사람이나 환경에 익숙해지는 데 시간이 조금 걸릴 수 있어요. 처음 몇 주는 무리해서 맞추려 하지 말고, 믿을 만한 사람 한두 명과 꾸준히 연락하며 천천히 적응해 보세요.',
  ],
  love: [
    '마음을 표현하는 힘이 좋은 편이에요. 진심을 담아 솔직하게 말하면 상대에게도 잘 전해질 거예요.',
    '연애 쪽은 무난해요. 서두르기보다 상대의 반응을 보며 한 걸음씩 다가가는 게 잘 맞아요.',
    '연애 쪽은 지금 조금 조심스러운 때예요. 마음을 급하게 확인받으려 하기보다, 편하게 대화하는 시간을 먼저 늘려 보세요.',
  ],
  career: [
    '일과 공부에서 끝까지 해내는 힘이 좋게 나왔어요. 목표를 작게 나눠 하나씩 끝내 가면 자신감도 함께 붙을 거예요.',
    '일과 공부는 무난해요. 새로운 걸 많이 벌이기보다 지금 하던 것을 꾸준히 이어 가는 게 좋아요.',
    '일과 공부 쪽은 힘이 조금 빠지기 쉬운 때예요. 할 일을 한꺼번에 하려 하지 말고, 꼭 해야 하는 것 세 가지만 골라 순서대로 해 보세요.',
  ],
};

/** 한 분야만 보는 고민 중 분야 이름만으로는 조언이 맞지 않는 것 (친구와 다툼, 마음 돌보기) */
const GUIDE_TIP: Partial<Record<Guide, [string, string, string]>> = {
  relation: [
    '사람 사이에서 마음을 잘 전하는 편이라, 진심을 담아 먼저 연락하면 생각보다 쉽게 풀릴 수 있어요.',
    '관계 쪽은 무난해요. 길게 설명하기보다 짧고 솔직한 한마디부터 건네 보세요.',
    '지금은 말이 엇갈리기 쉬운 때예요. 마음이 가라앉을 때까지 하루 이틀 기다렸다가, 하고 싶은 말을 미리 적어 보고 차분히 전해 보세요.',
  ],
  care: [
    '다시 힘을 낼 수 있는 기운이 있어요. 그래도 억지로 괜찮은 척하기보다 좋아하는 일로 마음을 채워 주세요.',
    '큰 변화보다 잠, 식사, 짧은 산책처럼 작은 것부터 챙기면 마음도 조금씩 가벼워져요.',
    '지금은 마음이 많이 지치기 쉬운 때예요. 중요한 결정은 잠시 미루고, 믿을 만한 사람에게 지금 기분을 털어놓아 보세요.',
  ],
};

/** 마음이 힘든 고민은 "준비" 같은 말 대신 마음을 돌보는 말로 마무리 */
const CARE_WRAP: [string, string, string] = [
  '지금처럼 나를 잘 챙기면 금방 다시 기운이 날 거예요.',
  '천천히 가도 괜찮아요. 오늘 하루를 잘 보낸 것만으로도 충분해요.',
  '힘든 마음이 오래간다면 학교 상담실이나 전문가와 이야기해 보는 것도 꼭 생각해 보세요.',
];

/**
 * 여러 분야를 보는 고민의 분야별 조언 [좋음, 보통, 조심] (situations.ts의 look 이름과 같아야 함)
 * 몇 분야가 좋고 약한지는 앞 문단에서 이미 말했으므로, 여기서는 무엇을 하면 좋을지만 말함
 */
const LOOK_TIP: Record<string, [string, string, string]> = {
  '돈 관리': [
    '돈은 미리 세운 예산 안에서만 움직이면 지금의 좋은 기운을 그대로 살릴 수 있어요.',
    '돈은 큰돈이 나가기 전에 한 달 동안 꼭 나가는 돈을 적어 두면 흔들릴 일이 줄어요.',
    '돈은 시작하기 전에 꼭 나갈 돈을 먼저 적어 보고, 예상보다 넉넉하게 여유 돈을 남겨 두세요.',
  ],
  '생활 리듬': [
    '지금처럼 잠자는 시간과 식사 습관만 지키면 바뀐 생활에도 금방 적응할 거예요.',
    '바쁜 때에도 잠자는 시간만은 일정하게 지켜 주세요.',
    '큰 변화를 앞두고는 잠자는 시간과 식사 시간부터 일정하게 맞춰 두고, 일이 몰리는 날은 쉬는 시간을 미리 정해 두세요.',
  ],
  '새로운 환경 적응': [
    '새 동네에도 금방 익숙해지는 편이라, 이사 후 동네를 한 바퀴 둘러보면 금방 내 동네처럼 느껴질 거예요.',
    '이사 전에 집 주변의 마트, 병원, 정류장 위치를 한 번 확인해 두면 적응이 훨씬 쉬워요.',
    '새 동네에 익숙해지는 데 시간이 걸릴 수 있으니, 계약 전에 집 주변을 몇 번 걸어 보며 동네 분위기를 미리 익혀 두세요.',
  ],
  체력: [
    '체력이 받쳐 주니 하고 싶은 일정을 넉넉히 넣어도 괜찮아요.',
    '일정 사이사이에 쉬는 시간을 끼워 두면 끝까지 즐겁게 다닐 수 있어요.',
    '일정을 빡빡하게 잡기보다 하루에 한두 곳만 정하고, 쉬는 시간을 꼭 넣어 두세요.',
  ],
  '사람들과의 어울림': [
    '처음 보는 사람과도 금방 어울리는 편이라, 먼저 말을 걸어 보면 좋은 인연이 생기기 쉬워요.',
    '처음부터 많이 친해지려 하기보다 인사와 짧은 대화부터 쌓아 가면 충분해요.',
    '처음에는 낯설 수 있으니 무리해서 맞추려 하지 말고, 편한 사람 한 명과 먼저 가까워져 보세요.',
  ],
  꾸준함: [
    '한번 시작하면 끝까지 이어 가는 힘이 있으니, 처음 목표를 조금 크게 잡아도 괜찮아요.',
    '처음부터 욕심내기보다 매일 조금씩 할 수 있는 만큼만 정해 두세요.',
    '금방 지치지 않도록 목표를 아주 작게 나누고, 하루에 하나씩만 해 보세요.',
  ],
  '마음의 여유': [
    '마음의 여유가 있는 편이라, 한 걸음 물러서서 보면 생각보다 쉽게 정리될 거예요.',
    '답답할 때는 잠깐 자리를 벗어나 숨을 고른 뒤에 다시 생각해 보세요.',
    '마음이 쉽게 지칠 수 있으니, 중요한 결정이나 말은 잠시 미루고 먼저 푹 쉬어 주세요.',
  ],
  '대화로 풀어 가는 힘': [
    '대화로 잘 풀어 가는 편이라, 마음이 가라앉은 뒤 솔직하게 이야기하면 오해가 금방 풀릴 거예요.',
    "말할 때는 상대 탓보다 '나는 이래서 속상했어'처럼 내 마음을 중심으로 말해 보세요.",
    '지금 말하면 감정이 섞이기 쉬우니, 하고 싶은 말을 먼저 적어 보고 하루 정도 지난 뒤에 전해 보세요.',
  ],
  '차근차근 해결하는 힘': [
    '하나씩 풀어 가는 힘이 있으니, 걱정되는 일을 적어 보고 할 수 있는 것부터 해 보세요.',
    '걱정을 종이에 적어 보고, 지금 할 수 있는 것과 없는 것을 나눠 보세요.',
    '한꺼번에 해결하려 하지 말고, 오늘 할 수 있는 일 딱 하나만 정해서 해 보세요.',
  ],
  '해내는 힘': [
    '끝까지 해내는 힘이 있으니, 정했다면 미루지 말고 첫걸음을 떼 보세요.',
    '목표를 작게 나눠 두면 중간에 흔들려도 다시 이어 가기 쉬워요.',
    '결정하기 전에 해야 할 일을 적어 보고, 감당할 수 있는 만큼인지 먼저 따져 보세요.',
  ],
  '사람들과의 관계': [
    '주변 사람들의 도움을 받기 쉬우니, 혼자 고민하지 말고 믿을 만한 사람에게 의견을 물어보세요.',
    '가까운 사람 한두 명에게 의견을 들어 보면 생각이 정리되는 데 도움이 돼요.',
    '주변 의견에 너무 흔들리지 않도록, 내가 정말 원하는 것을 먼저 적어 보세요.',
  ],
};

const WRAP: [string, string, string] = [
  '준비한 만큼 좋은 결과로 이어지기 쉬운 때예요.',
  '하나씩 확인하면서 가면 충분히 괜찮아요.',
  '안 된다는 뜻이 아니라, 조금 더 준비하면 훨씬 수월해진다는 뜻이에요.',
];

/**
 * 결론과 이유 뒤의 조언 한 문단: 손금·관상·사주를 분야마다 종합해서, 결론과 관계있는 분야만 골라 조언 (최대 두 개)
 *  - 결론이 조심이면 약한 분야, 좋음이면 좋은 분야 (좋음인데 약한 분야가 있으면 "다만"으로 하나 덧붙임)
 *  - 보통이면 약한 분야를 먼저, 없으면 좋은 분야 / 모두 보통이면 하나만
 */
export function sayAdvice(rule: FortuneRule, results: FortuneResult[], j: Judgement): string {
  if (rule.today) return '';
  const rows = rule.topics.flatMap((topic, i) => {
    const parts = PERSONAL.flatMap((kind) => {
      const value = find(results, kind)?.scores?.[topic];
      return isNumber(value) ? [{ value, weight: WEIGHT[kind] }] : [];
    });
    return parts.length > 0 ? [{ topic, label: rule.look?.[i], answer: decide(parts).answer }] : [];
  });
  if (rows.length === 0) return '';
  const tipOf = (row: (typeof rows)[number]) =>
    pickByAnswer((row.label && LOOK_TIP[row.label]) || (!rule.look && GUIDE_TIP[rule.guide]) || TIP[row.topic], row.answer);
  const of = (a: Answer) => rows.filter((r) => r.answer === a);

  let tips: string[];
  if (j.answer === 'good') {
    tips = of('good').slice(0, 2).map(tipOf);
    const weak = of('careful')[0];
    if (weak && tips.length < 2) tips.push(`다만 ${tipOf(weak)}`);
  } else if (j.answer === 'careful') {
    tips = of('careful').slice(0, 2).map(tipOf);
  } else {
    tips = (of('careful').length > 0 ? of('careful') : of('good')).slice(0, 2).map(tipOf);
  }
  if (tips.length === 0) tips = [tipOf(rows[0])];
  return `종합해서 조언드리면, ${[...tips, pickByAnswer(rule.guide === 'care' ? CARE_WRAP : WRAP, j.answer)].join(' ')}`;
}

/** 이어지는 답변에서 쓸 풀이: 아직 말하지 않은 문장 중 질문과 가장 가까운 것 */
export function sayMore(rule: FortuneRule, results: FortuneResult[], j: Judgement, said: string, score: (text: string) => number): string {
  if (rule.look) return ''; // 여러 분야를 보는 고민에 풀이 한 문장만 끼워 넣으면 앞뒤가 이어지지 않음
  const rest = linesOf(rule, results, j)
    .filter((l) => !said.includes(l.text))
    .sort((a, b) => score(b.text) - score(a.text));
  return rest[0] ? `또 ${rest[0].text}${/[.!?]$/.test(rest[0].text) ? '' : '.'}` : '';
}

/** 판단할 결과가 없을 때의 안내와 추천 테스트 */
export function needTest(rule: FortuneRule, results: FortuneResult[]): { text: string; kind: FortuneKind } {
  if (rule.today) return { text: '오늘 본 별자리 운세가 없어서 오늘의 운은 아직 봐 드릴 수 없어요.', kind: 'zodiac' };
  if (results.length === 0) {
    return { text: '아직 불러온 결과가 없어서 괜찮은지 봐 드릴 수 없어요. 손금과 관상을 보고, 별자리 운세에서 생년월일도 넣어 주시면 사주까지 함께 봐 드릴게요.', kind: 'palm' };
  }
  if (results.every((r) => r.kind === 'zodiac')) {
    return { text: '별자리 운세는 하루 운세라서 이 고민을 판단하기에는 맞지 않아요. 손금이나 관상을 보고 오시면 괜찮은지 봐 드릴게요.', kind: 'palm' };
  }
  return { text: '지금 불러온 결과만으로는 이 고민을 판단하기 어려워요. 손금이나 관상을 새로 보고 오시면 괜찮은지 봐 드릴게요.', kind: find(results, 'palm') ? 'face' : 'palm' };
}

/** 이어지는 질문에 대한 답 [좋음, 보통, 조심] */
const FOLLOW: Record<Guide, [string, string, string]> = {
  love: ['네, 상대가 편안해 보인다면 먼저 작은 표현을 해 봐도 괜찮아 보여요.', '나쁘지 않아요. 다만 상대의 반응을 보면서 한 걸음씩 다가가세요.', '지금은 서두르지 않는 게 좋아 보여요. 조금 더 지켜본 뒤에 움직이세요.'],
  relation: ['네, 먼저 이야기를 꺼내 봐도 괜찮아 보여요.', '나쁘지 않아요. 다만 짧고 가볍게 시작하는 게 좋아요.', '지금 바로보다는 마음이 가라앉고 할 말을 정리한 뒤가 좋아 보여요.'],
  money: ['괜찮은 편이지만 돈을 더 써도 된다는 뜻은 아니에요. 세워 둔 계획을 지켜 보세요.', '무난해요. 새로운 일보다 매달 나가는 돈부터 확인하세요.', '지금은 큰돈이 드는 결정은 미루는 게 좋아 보여요.'],
  career: ['네, 완벽해질 때까지 기다리지 말고 지금 할 수 있는 것부터 시작해도 좋아 보여요.', '나쁘지 않아요. 지금 하던 것을 이어 가면서 급한 것부터 하나씩 하세요.', '새로 벌이기보다 빠뜨린 것부터 확인하는 게 좋아 보여요.'],
  health: ['네, 부담 없는 습관 하나를 시작해도 좋아 보여요.', '새로운 목표보다 지금 생활을 일정하게 지키는 게 좋아 보여요.', '목표를 조금 낮추고 쉬는 시간부터 챙기는 게 좋아 보여요.'],
  care: ['다시 힘을 낼 수 있는 편으로 나왔지만, 억지로 참을 필요는 없어요.', '큰 변화보다 마음이 편해지는 작은 일 하나면 충분해요.', '중요한 결정은 잠시 미루고 마음부터 돌봐 주세요.'],
  general: ['네, 필요한 조건을 확인했다면 시작해 봐도 괜찮아 보여요.', '나쁘지 않아요. 서두르지 말고 비교해 본 뒤에 정하세요.', '급하지 않다면 조금 더 알아본 뒤에 정하는 게 좋아 보여요.'],
};

export function sayFollowUp(rule: FortuneRule, j: Judgement): string {
  return pickByAnswer(FOLLOW[rule.guide], j.answer);
}

/**
 * "내 결과 종합해 줘": 결과를 하나씩 나열하지 않고 하나로 묶어서 말함
 * 전체 운(손금·관상·사주의 모든 분야 평균 + 타로 분위기, 상담과 같은 방식) → 가장 좋은 운과 약한 운 → 타고난 성향 한 줄 → 오늘 하루(별자리)
 */
export function sayOverall(results: FortuneResult[]): string {
  const parts: { kind: FortuneKind; value: number; weight: number }[] = [];
  for (const kind of PERSONAL) {
    const scores = Object.values(find(results, kind)?.scores ?? {}).filter(isNumber);
    if (scores.length > 0) parts.push({ kind, value: average(scores), weight: WEIGHT[kind] });
  }
  const tarot = find(results, 'tarot');
  const flow = tarot && tarotFlow(tarot);
  if (isNumber(flow)) parts.push({ kind: 'tarot', value: flow, weight: TAROT_WEIGHT.other });

  const zodiac = zodiacOn(todayString(), results);
  const zodiacScores = Object.values(zodiac?.scores ?? {}).filter(isNumber);
  const today = zodiacScores.length
    ? `오늘 하루만 보면 ${pickByAnswer(['좋은 일이 생기기 쉬운 날이에요', '무난한 날이에요', '조금 조심하며 보내면 좋은 날이에요'], toAnswer(average(zodiacScores)))}.`
    : '';
  if (parts.length === 0) return today ? `아직 손금이나 관상이 없어서 오늘 하루만 볼 수 있어요. ${today}` : '';

  const { answer } = decide(parts);
  const kinds = parts.map((p) => p.kind);
  const verdict = `${withParticle(kinds, '을/를')} ${kinds.length > 1 ? '모두 종합하면' : '보면'}, ${pickByAnswer(['전체적으로 좋은 운을 타고난 편이에요', '전체적으로 무난하고 고른 운이에요', '전체적으로 서두르기보다 차근차근 가는 게 잘 맞는 운이에요'], answer)}.`;
  // 타고난 성향은 비중이 큰 결과의 풀이 한 문장
  const main = (['palm', 'face', 'saju'] as const).map((k) => find(results, k)).find((r) => r?.summary);
  const first = main ? split(plain(main.summary))[0] : '';
  const nature = first ? `타고난 성향은 ${/[.!?]$/.test(first) ? first : `${first}.`}` : '';
  return [verdict, [compareTopics(results), nature, today].filter(Boolean).join(' ')].filter(Boolean).join('\n\n');
}

/** 종합: 손금·관상·사주를 모아 가장 좋은 분야와 더 챙길 분야를 알려 줌 (하루 운세인 별자리는 제외) */
export function compareTopics(results: FortuneResult[]): string {
  const kinds = PERSONAL.filter((k) => find(results, k)?.scores);
  const rows = (Object.keys(TOPIC_LABELS) as FortuneTopic[])
    .map((topic) => ({
      label: TOPIC_LABELS[topic],
      parts: kinds.flatMap((k) => {
        const value = find(results, k)!.scores![topic];
        return isNumber(value) ? [{ value, weight: WEIGHT[k] }] : [];
      }),
    }))
    .filter((x) => x.parts.length > 0)
    .map((x) => ({ label: x.label, mean: weightedAverage(x.parts) }))
    .sort((a, b) => b.mean - a.mean);
  if (rows.length < 2) return '';
  const seen = `${withParticle([...kinds], '을/를')} ${kinds.length > 1 ? '함께 ' : ''}보면`;
  const [top, low] = [rows[0], rows[rows.length - 1]];
  if (top.mean - low.mean < 0.5) return `${seen} 모든 운이 비슷하게 고른 편이에요.`;
  return `${seen} ${top.label}이 가장 좋게 나왔고, ${low.label}은 다른 운보다 조금 약하게 나왔어요. ${low.label} 쪽을 조금 더 챙겨 보세요.`;
}
