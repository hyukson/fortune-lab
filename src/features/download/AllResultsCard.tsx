// 담당: 장진영
// "내 운세 한 장으로 저장" — 손금·관상·별자리·타로의 가장 최근 결과를 이미지 한 장에 모으는 저장용 카드
//
// 데이터: AI 운세 상담의 결과 보관함(chatbot/resultStore)을 "읽기만" 함
//   → 각 기능이 결과 화면에서 이미 저장해 둔 제목·요약·분야별 점수를 그대로 사용 (사진은 저장되지 않아 들어가지 않음)
// 모양: DownloadButton의 card로 넘기면 다른 결과 이미지와 같은 크기(1968×2226)로 저장됨
//   ① 머리말: 날짜, 본 운세 개수, 종합 한 줄(가장 점수가 높은 분야)
//   ② 2×2 칸: 운세별 결과 제목 + 요약 (안 본 운세는 흐린 칸)
//   ③ 분야별 운세 모아 보기: 점수가 있는 결과들의 분야별 평균 (막대)
//
// [AI 사용 표시] 이 파일은 Claude(AI)의 도움을 받아 작성했습니다.

import { TOPIC_LABELS, type FortuneKind, type FortuneResult, type FortuneTopic } from '../chatbot/resultStore';

/** 칸 순서와 이름 (메인 메뉴 一二三四 순서) */
const PANELS: { kind: FortuneKind; ko: string; obj: string; en: string }[] = [
  { kind: 'palm', ko: '손금', obj: '손금을', en: 'PALM' },
  { kind: 'face', ko: '관상', obj: '관상을', en: 'FACE' },
  { kind: 'zodiac', ko: '별자리', obj: '별자리 운세를', en: 'ZODIAC' },
  { kind: 'tarot', ko: '타로', obj: '타로를', en: 'TAROT' },
];

/** 막대로 보여 줄 분야 (네 가지 운세에 공통으로 많이 있는 것만) */
const BAR_TOPICS: { key: FortuneTopic; label: string }[] = [
  { key: 'love', label: '애정운' },
  { key: 'money', label: '금전운' },
  { key: 'career', label: '진로운' },
  { key: 'health', label: '건강운' },
];

function todayText() {
  const d = new Date();
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/**
 * 분야별 평균 점수 (1~5). 그 분야 점수를 가진 결과가 없으면 null
 * [AI 도움: Claude]
 */
function topicAverages(results: FortuneResult[]) {
  return BAR_TOPICS.map(({ key, label }) => {
    const values = results.map((r) => r.scores?.[key]).filter((v): v is number => typeof v === 'number');
    const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    return { key, label, avg, count: values.length };
  });
}

/**
 * 가장 점수가 높은 분야 하나 (점수가 없거나, 모든 분야 점수가 같으면 null)
 * [AI 도움: Claude]
 */
function bestTopic(averages: ReturnType<typeof topicAverages>) {
  const scored = averages.filter((a) => a.avg !== null);
  if (scored.length === 0) return null;
  const max = Math.max(...scored.map((a) => a.avg!));
  const top = scored.filter((a) => a.avg === max);
  return top.length === scored.length ? null : top[0]; // 모두 같으면 "가장"이라고 할 수 없음
}

/**
 * 머리말의 종합 한 줄
 * - 가장 높은 분야가 있으면 그 분야를 짚어 줌
 * - 모든 분야가 같으면 평균에 따라 "고르게 밝은 / 고르게 차분한"
 * [AI 도움: Claude]
 */
function headline(averages: ReturnType<typeof topicAverages>): string {
  const scored = averages.filter((a) => a.avg !== null);
  if (scored.length === 0) return '지금까지 본 운세를 한 장에 모았어요';
  const best = bestTopic(averages);
  if (best) return `지금은 ${best.label}이 가장 밝게 빛나는 때예요`;
  return scored[0].avg! >= 3.5 ? '모든 분야가 고르게 밝은 때예요' : '모든 분야가 고르게 차분한 때예요';
}

/**
 * 운세 한 칸에 덧붙일 분야별 풀이 2줄 (점수가 높은 분야부터)
 * [AI 도움: Claude]
 */
function topLines(r: FortuneResult) {
  return (Object.entries(r.topics ?? {}) as [FortuneTopic, string | undefined][])
    .filter((e): e is [FortuneTopic, string] => !!e[1])
    .sort((a, b) => (r.scores?.[b[0]] ?? 0) - (r.scores?.[a[0]] ?? 0))
    .slice(0, 2)
    .map(([key, text]) => ({ key, label: TOPIC_LABELS[key], score: r.scores?.[key], text }));
}

export default function AllResultsCard({ saved }: { saved: Partial<Record<FortuneKind, FortuneResult>> }) {
  const results = PANELS.map((p) => saved[p.kind]).filter((r): r is FortuneResult => !!r);
  const averages = topicAverages(results);
  const bestKey = bestTopic(averages)?.key;

  return (
    <>
      <header>
        <p className="dl-kicker">MY FORTUNE</p>
        <p className="dl-meta">
          {todayText()} · 네 가지 운세 중 {results.length}가지
        </p>
        <h2 className="dl-title all-title">{headline(averages)}</h2>
      </header>

      <div className="all-grid">
        {PANELS.map(({ kind, ko, obj, en }) => {
          const r = saved[kind];
          return (
            <section key={kind} className={`all-panel${r ? '' : ' is-empty'}`}>
              <h3 className="dl-label">
                <small>{en}</small> {ko}
              </h3>
              {r ? (
                <>
                  <p className="all-panel-title">{r.title}</p>
                  <p className="all-panel-summary">{r.summary}</p>
                  <ul className="all-panel-topics">
                    {topLines(r).map((t) => (
                      <li key={t.key}>
                        <b>
                          {t.label}
                          {t.score ? ` ${'★'.repeat(t.score)}` : ''}
                        </b>{' '}
                        {t.text}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="all-panel-summary">아직 보지 않았어요. 운세연구소에서 {obj} 보면 이 칸이 채워져요.</p>
              )}
            </section>
          );
        })}
      </div>

      {averages.some((a) => a.avg !== null) && (
        <section>
          <h3 className="dl-label">
            <small>SUMMARY</small> 분야별 운세 모아 보기
          </h3>
          <ul className="dl-bars">
            {averages
              .filter((a) => a.avg !== null)
              .map((a) => (
                <li key={a.key} className={a.key === bestKey ? 'is-best' : undefined}>
                  <span>{a.label}</span>
                  <span className="dl-bar">
                    <span style={{ width: `${(a.avg! / 5) * 100}%` }} />
                  </span>
                  <b>{a.avg!.toFixed(1)}</b>
                </li>
              ))}
          </ul>
        </section>
      )}

      <p className="dl-note">각 운세의 가장 최근 결과를 모았어요 · 분야별 점수는 5점 만점 평균이에요.</p>
    </>
  );
}
