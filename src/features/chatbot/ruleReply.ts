// 담당: 김예진
// 규칙 기반 상담 (AI 서버가 없거나 연결에 실패했을 때 사용)
//
// 답변 순서: 공감 → 결론("괜찮아 보여요") → 그렇게 본 이유 → 조언 → 되묻기
// 무엇을 보고 괜찮은지 판단하는 규칙은 fortuneReading.ts에 있습니다.
// 상황별 문장은 situations.ts에 모여 있고, 이 파일은 "무엇을 골라 어떻게 이어 붙일지"만 정합니다.
// ⚠️ 문장을 진짜로 이해하는 것은 아니라서, 준비되지 않은 고민에는 아는 척하지 않고 되묻습니다.
//
// [AI 사용 표시] 이 파일의 코드는 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

import { formatDate, getDailyRanking, todayString } from '../zodiac/fortune';
import { getSign } from '../zodiac/signs';
import { judge, needTest, plain, plainTitle, sayAdvice, sayFollowUp, sayMore, sayOverall, sayReason, sayTiming, sayVerdict } from './fortuneReading';
import type { ChatMessage } from './replies';
import { KIND_LABELS, KIND_PATHS, type FortuneKind, type FortuneResult } from './resultStore';
import { SITUATIONS, type Situation } from './situations';
import { readTiming } from './timing';

const ALL_KINDS: FortuneKind[] = ['palm', 'face', 'zodiac', 'tarot'];
const bot = (text: string, link?: ChatMessage['link']): ChatMessage => ({ role: 'bot', text, link });

// ---------------------------------------------------------------------------
// 위급한 말 — 운세보다 안전이 먼저
// ---------------------------------------------------------------------------

const CRISIS = /죽고\s*싶|죽고만|죽을래|죽어\s*버리|자살|자해|살기\s*싫|살고\s*싶지\s*않|사라지고\s*싶|목숨을|극단적\s*선택/;

/** 위급한 말이면 안내를, 아니면 null을 돌려줌 (AI 모드에서도 가장 먼저 확인) */
export function crisisReply(text: string): ChatMessage | null {
  if (!CRISIS.test(text)) return null;
  return bot(
    '그렇게 느낄 만큼 많이 힘드셨군요. 말해 줘서 정말 고마워요. 지금은 운세보다 당신의 안전이 가장 중요해요.\n\n' +
      '지금 스스로를 해칠 것 같거나 이미 다쳤다면 바로 119나 112에 연락하고, 가까이 있는 사람에게 곁에 있어 달라고 말해 주세요.\n\n' +
      '자살예방상담전화 109는 24시간 언제든 이야기를 들어 줘요. 무슨 말을 해야 할지 몰라도 괜찮아요. "지금 너무 힘들어요"라고만 해도 돼요.\n\n' +
      '지금 안전한 곳에 있나요? 곁에 연락할 수 있는 사람이 있나요?',
  );
}

// ---------------------------------------------------------------------------
// 고민 상담
// ---------------------------------------------------------------------------

const findSituation = (text: string) => SITUATIONS.find((s) => s.match.test(text));

/** 앞 이야기에 이어서 하는 말인지 ("그럼 내가 먼저 연락할까?", "어떻게 해?") */
const FOLLOW_UP = /^(그럼|그러면|그래서|그래도|근데|그런데|하지만|왜|어떻게|언제|내가|제가|먼저|또|더|아니|응|네|맞아|이어지는|앞에서)/;

/** "진로 때문에", "너무 멀어서"처럼 앞에서 말한 고민의 이유를 설명하는 말 */
const REASON = /때문|땜에|서요?[\s.!~]*$/;

/** 기간이나 날짜를 알려 주는 말 */
const TIME_WORDS = /(년|달|개월)\s*(째|동안|넘게)|오래|맨날|매일|매번|항상|계속|어제|오늘|내일|모레|주말|다음\s*주|\d+\s*월\s*\d+\s*일/;

/** 사람 사이의 고민 ("몇 년째 계속 싸워"라고 하면 새 고민이 아니라 이 고민을 이어 감) */
const RELATION = ['family', 'friend', 'friendDrift', 'friendFight', 'love', 'loverFight', 'loverContact', 'teamwork'];

/** 새 이야기를 하겠다는 말 */
const NEW_TOPIC = /(새로운|다른)\s*(고민|이야기|얘기)/;

type Current = {
  situation?: Situation; // 이야기하던 고민
  continuing: boolean; // 앞 고민을 이어 가는 말인지
  thread: string[]; // 이 고민으로 사용자가 한 말들 (단기·장기를 판단할 때 사용)
  unclear: boolean; // 앞 고민과 이어지는지 알 수 없는 말인지
};

/** 대화를 처음부터 따라가며 지금 어떤 고민을 이야기하는 중인지 찾음 */
function currentSituation(userTexts: string[]): Current {
  let situation: Situation | undefined;
  let thread: string[] = [];
  let justAsked = false; // 봇이 방금 되물었는지 (새 고민의 첫 답변은 항상 되묻기로 끝남)
  let continuing = false;
  let unclear = false;

  for (const text of userTexts) {
    if (NEW_TOPIC.test(text)) {
      situation = undefined;
      thread = [];
      justAsked = continuing = unclear = false;
      continue;
    }
    const found = findSituation(text);
    const followUp = FOLLOW_UP.test(text) || COMMON_QUESTIONS.some((q) => q.match.test(text));
    const readable = /[가-힣]/.test(text);

    if (!found) {
      // 되물은 질문에 대한 답이거나, 이어 가는 말이거나, 준비된 조언과 단어가 겹칠 때만 앞 고민으로 봄
      continuing = !!situation && readable && (justAsked || followUp || REASON.test(text) || TIME_WORDS.test(text) || situation.advice.some((a) => overlap(a, text) > 0));
      unclear = !continuing;
    } else {
      continuing =
        !!situation &&
        (found === situation ||
          found.id === 'anxious' ||
          found.id === 'angry' ||
          (found.id === 'decision' && followUp) ||
          (justAsked && REASON.test(text)) ||
          (TIME_WORDS.test(text) && /싸|다투|다퉜/.test(text) && RELATION.includes(situation.id)));
      unclear = false;
    }
    const isNew: boolean = !!found && !continuing;
    if (isNew) {
      situation = found;
      thread = [text];
    } else if (continuing) thread.push(text);
    justAsked = isNew;
  }
  return { situation, continuing, thread, unclear };
}

/** 어떤 고민에서든 나올 수 있는 질문과 답 */
const COMMON_QUESTIONS: { match: RegExp; reply: string }[] = [
  {
    match: /언제/,
    reply:
      '딱 맞는 날을 운세로 정해 드리기는 어려워요. 마음이 조금 차분하고, 꼭 필요한 준비를 마쳤을 때가 좋아요. 다른 사람과 함께하는 일이라면 상대가 편한 때도 먼저 물어보세요.',
  },
  {
    match: /안\s*되면|잘못되면|실패하면|거절|싫다고\s*하면|또\s*.{1,12}면/,
    reply:
      '바라는 대로 되지 않을까 봐 걱정되시는군요. 결과를 미리 알 수는 없지만, 그때 무엇을 할지 하나만 정해 두면 마음이 조금 놓일 거예요. 생각대로 안 되더라도 전부 내 탓으로 여기지는 마세요.',
  },
];

const STOP_WORDS = ['그럼', '그러', '그래', '근데', '그런', '내가', '제가', '너무', '정말', '자꾸', '어떻', '어떡', '하면', '할까', '좋을', '뭐부'];

/** 조언에 사용자가 쓴 단어(앞 두 글자)가 몇 개나 들어 있는지 */
function overlap(advice: string, text: string): number {
  return text
    .split(/[^가-힣]+/)
    .map((w) => w.slice(0, 2))
    .filter((w) => w.length === 2 && !STOP_WORDS.includes(w) && advice.includes(w)).length;
}

/** 아직 하지 않은 조언 중 사용자가 쓴 단어와 가장 많이 겹치는 것 (겹치는 게 없으면 순서대로) */
function pickAdvice(s: Situation, question: string, said: string): string | undefined {
  return s.advice.filter((a) => !said.includes(a)).sort((a, b) => overlap(b, question) - overlap(a, question))[0];
}

function counsel(s: Situation, continuing: boolean, thread: string[], results: FortuneResult[], history: ChatMessage[]): ChatMessage {
  const question = history[history.length - 1].text.trim();
  const said = history.filter((m) => m.role === 'bot').map((m) => m.text).join('\n');
  const rule = s.fortune;
  const timing = rule ? readTiming(rule.span, thread) : null;
  const judgement = rule && timing ? judge(rule, results, timing) : null;

  // 처음 꺼낸 고민: 공감 → 결론과 이유 → 조언 → 되묻기
  if (!continuing && !said.includes(s.empathy)) {
    if (rule && !judgement) {
      const need = needTest(rule, results);
      return bot([s.empathy, need.text, s.advice[0]].join('\n\n'), { to: KIND_PATHS[need.kind], label: `${KIND_LABELS[need.kind]} 보러 가기` });
    }
    const fortune = rule && judgement ? [sayVerdict(rule, judgement), sayReason(rule, results, judgement), sayAdvice(rule, results, judgement)].filter(Boolean) : [];
    return bot([s.empathy, ...fortune, s.advice[0], s.ask].join('\n\n'));
  }

  // 이어지는 이야기: 질문에는 결과에 맞는 답을, 이유를 들려줬을 때는 새로운 풀이를 먼저 사용
  const isQuestion = /[?？]\s*$|까요?$|어떡해$|어떻게\s*해$|하지$/.test(question);
  const more = rule && judgement ? sayMore(rule, results, judgement, said, (text) => overlap(text, question)) : '';
  const follow = rule && judgement ? sayFollowUp(rule, judgement) : '';

  // 이야기하다가 오래된 일이거나 날짜가 다르다는 걸 알게 되면 다시 판단해서 알려 줌
  const before = rule && !rule.today ? readTiming(rule.span, thread.slice(0, -1)) : null;
  if (continuing && rule && judgement && timing && before && (before.span !== timing.span || before.date !== timing.date)) {
    const heard = before.span === timing.span ? '날짜를 알려 주셔서 고마워요.' : timing.span === 'long' ? '오래 이어진 일이군요.' : '가까운 일이군요.';
    const again = sayReason(rule, results, judgement);
    return bot([`${heard} 다시 보면 이래요.`, sayVerdict(rule, judgement), again, pickAdvice(s, question, said)].filter(Boolean).join('\n\n'));
  }
  // "언제", "안 되면", "뭘", "어떻게"처럼 괜찮은지를 묻는 게 아니면 "네, 괜찮아요"라고 답하지 않음
  const asksIfOkay = isQuestion && /까요?[?？\s]*$|괜찮|돼[?？\s]*$|될까/.test(question) && !/언제|뭐|뭘|무엇|어떻게|어디|왜|면/.test(question);
  const fromFortune = asksIfOkay && !said.includes(follow) ? follow : more;

  const common = COMMON_QUESTIONS.find((q) => q.match.test(question) && !said.includes(q.reply));
  const advice = common?.reply ?? pickAdvice(s, question, said);
  if (!advice && !fromFortune) {
    // 풀이와 조언을 다 썼으면 같은 말을 반복하지 않고 솔직하게 말함
    return bot(
      '이 고민에 대해 결과와 함께 드릴 수 있는 이야기는 다 드린 것 같아요. 지금까지 나눈 이야기 중에서 오늘 해 볼 만한 게 있었나요? 믿을 만한 사람과 조금 더 이야기해 보는 것도 좋아요.',
    );
  }
  return bot([isQuestion ? '' : '이야기해 주셔서 고마워요.', fromFortune, advice].filter(Boolean).join(' '));
}

// ---------------------------------------------------------------------------
// 결과 다시 보기 · 종합 · 생일
// ---------------------------------------------------------------------------

function findKind(text: string): FortuneKind | null {
  if (/손금/.test(text)) return 'palm';
  if (/관상/.test(text)) return 'face';
  if (/사주/.test(text)) return 'saju';
  if (/별자리/.test(text)) return 'zodiac';
  if (/타로/.test(text)) return 'tarot';
  return null;
}

function recap(kind: FortuneKind, results: FortuneResult[]): ChatMessage {
  const r = results.find((x) => x.kind === kind);
  const label = KIND_LABELS[kind];
  if (!r && kind === 'saju') return bot('별자리 운세에서 생년월일을 넣어 주시면 사주도 함께 봐 드릴게요.', { to: KIND_PATHS.zodiac, label: '별자리 운세 보러 가기' });
  if (!r) return bot(`아직 ${label} 결과가 없어요. 보고 오시면 그 이야기도 함께 나눌 수 있어요.`, { to: KIND_PATHS[kind], label: `${label} 보러 가기` });
  const details = [...new Set(Object.values(r.topics ?? {}))].filter((t) => t && t !== r.summary);
  return bot([`${label}에서는 「${plainTitle(r.title)}」 결과가 나왔어요. ${plain(r.summary)}`, details.join('\n\n'), kind === 'saju' ? '태어난 시간은 빼고 간단하게 본 풀이예요.' : '', '이 중에서 마음에 걸리는 부분이 있나요?'].filter(Boolean).join('\n\n'));
}

function overall(results: FortuneResult[]): ChatMessage {
  if (results.length === 0) {
    return bot('아직 본 테스트가 없어서 정리해 드릴 결과가 없어요. 생일을 알려 주시면 오늘의 별자리 순위는 바로 봐 드릴게요.', { to: '/zodiac', label: '별자리 운세 보러 가기' });
  }
  // 결과를 하나씩 나열하지 않고 하나로 묶어서 말함 (테스트별 결과는 "손금 결과 다시 보여줘"처럼 따로 물어보면 보여 줌)
  const summary = sayOverall(results);
  if (!summary) return bot('지금 불러온 결과만으로는 종합하기 어려워요. 손금이나 관상을 보고 오시면 하나로 정리해 드릴게요.', { to: KIND_PATHS.palm, label: '손금 보러 가기' });
  return bot([summary, '궁금한 고민을 말씀해 주시면 이 결과를 바탕으로 봐 드릴게요. 테스트별 결과는 "손금 결과 다시 보여줘"처럼 물어보시면 돼요.'].join('\n\n'));
}

/** "3월 5일생", "생일은 2004-03-05"에서 월·일 찾기. "12월 3일에 시험이야" 같은 다른 날짜는 생일로 보지 않음 */
function findBirthday(text: string): [number, number] | null {
  const m = text.match(/(?:\d{4}\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?/);
  if (!m) return null;
  const onlyDate = text.replace(m[0], '').replace(/[\s.!?]|생|이야|이에요|예요|요/g, '') === '';
  if (!onlyDate && !/생일|일\s*생|태어/.test(text)) return null;
  const [month, day] = [Number(m[1]), Number(m[2])];
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? [month, day] : null;
}

function zodiacToday(month: number, day: number): ChatMessage {
  const sign = getSign(month, day);
  const row = getDailyRanking(todayString()).find((r) => r.sign.id === sign.id)!;
  const change =
    row.change > 0 ? `어제보다 ${row.change}계단 올랐어요` : row.change < 0 ? `어제보다 ${-row.change}계단 내려갔어요` : '어제와 같아요';
  return bot(`${month}월 ${day}일에 태어나셨다면 ${sign.name}예요. 오늘은 12개 별자리 중 ${row.rank}위로, ${change}.\n\n별자리 운세를 보고 오시면 오늘의 풀이까지 함께 이야기할 수 있어요.`, {
    to: '/zodiac',
    label: '별자리 운세 자세히 보기',
  });
}

// ---------------------------------------------------------------------------
// 메인
// ---------------------------------------------------------------------------

export function ruleReply(history: ChatMessage[], results: FortuneResult[]): ChatMessage {
  const userTexts = history.filter((m) => m.role === 'user').map((m) => m.text.trim());
  const question = userTexts[userTexts.length - 1] ?? '';

  const crisis = crisisReply(question);
  if (crisis) return crisis;
  // 방금 전까지 위급한 이야기를 했다면 바로 운세 상담으로 돌아가지 않음
  if (userTexts.slice(-4, -1).some((t) => CRISIS.test(t))) {
    return bot(
      '이야기를 이어 가 줘서 고마워요. 저는 정해진 답만 할 수 있는 상담봇이라, 지금은 직접 이야기를 들어 줄 사람과 연결되는 게 더 중요해요.\n\n' +
        '109에 전화하거나, 가까운 사람에게 "지금 혼자 있기 힘들어"라고 말해 주세요. 당장 위험하다고 느껴지면 119나 112에 바로 연락해 주세요.',
    );
  }

  const kind = findKind(question);
  if (kind && /결과|다시|보여|알려|정리|어땠/.test(question)) return recap(kind, results);
  if (/종합|요약|총운|결과.{0,6}(정리|알려|보여)/.test(question)) return overall(results);
  const birthday = findBirthday(question);
  if (birthday) return zodiacToday(...birthday);
  if (/^(정말\s*|너무\s*)?(고마|감사|땡큐)/.test(question)) return bot('저도 이야기 들려주셔서 고마워요. 오늘 마음이 조금이라도 가벼워졌으면 좋겠어요 ✨');

  // 짧은 대답에는 조언을 더하지 않고 받아 주기만 함
  if (/^(응+|네+|넵|알겠\S*|알았\S*|그럴게\S*|해\s*볼게\S*|그렇구나|오케이)[\s.!~]*$/.test(question)) {
    return bot('네, 한 번에 다 하려 하지 말고 할 수 있는 만큼만 천천히 해 보세요. 더 이야기하고 싶은 게 있으면 편하게 들려주세요.');
  }

  if (/(너|넌|네가|당신|혹시|봇|진짜).{0,8}(AI|인공지능|사람이|로봇|챗봇|챗GPT)/i.test(question)) {
    return bot('지금 답하고 있는 저는 진짜 AI가 아니라, 준비된 문장 중에서 고민에 맞는 것을 골라 답하는 상담봇이에요. 그래서 말씀을 다 이해하지 못할 때도 있어요. 중요한 결정은 믿을 만한 사람과도 꼭 이야기해 보세요.');
  }

  // 고민이 아닌 질문은 상담 중에도 먼저 답함
  if (!findSituation(question)) {
    if (kind) return recap(kind, results);
    if (/운세/.test(question)) return overall(results);
    if (/테스트|기능/.test(question)) {
      const next = ALL_KINDS.find((k) => !results.some((r) => r.kind === k));
      return bot(
        '손금, 관상, 별자리 운세, 타로를 볼 수 있어요. 별자리 운세에서 생년월일을 넣으면 상담할 때 사주도 함께 봐 드려요. 지금 떠오르는 고민이 있다면 타로를, 가볍게 시작하고 싶다면 별자리 운세를 추천해요.',
        next && { to: KIND_PATHS[next], label: `${KIND_LABELS[next]} 보러 가기` },
      );
    }
    if (/^(안녕|하이|반가)/.test(question)) return bot('안녕하세요, 반가워요! 오늘은 어떤 이야기를 나눠 볼까요?');
    if (/(얘기|이야기|상담).{0,6}(해도|들어|가능)/.test(question)) return bot('그럼요, 편하게 이야기해 주세요. 요즘 어떤 일이 마음에 걸리세요?');
  }

  // 새 고민이거나, 앞 고민에서 이어지는 말일 때
  if (NEW_TOPIC.test(question)) return bot('네, 새로운 이야기도 좋아요. 어떤 일이 있었나요?');
  const { situation, continuing, thread, unclear } = currentSituation(userTexts);
  if (situation && !unclear) return counsel(situation, continuing, thread, results, history);
  if (situation && /[가-힣]/.test(question)) {
    return bot('제가 그 말을 정확히 이해하지 못했어요. 앞에서 나눈 고민과 이어지는 이야기인가요, 아니면 새로운 이야기인가요?');
  }

  return bot('말씀하신 내용을 제가 정확히 이해하지 못했어요. 어떤 일이 있었고 지금 어떤 기분인지 조금만 더 들려주시겠어요?');
}
