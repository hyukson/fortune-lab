import { useCallback, useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import PageLayout from '../../components/PageLayout';
import { saveFortuneResult } from '../chatbot/resultStore';
import NextSteps from '../../components/NextSteps';
import DownloadButton from '../download/DownloadButton';
import ShareButton from '../download/ShareButton';
import { formatDate, getDailyRanking, getFortune, todayString, type Fortune, type Scores } from './fortune';
import ZodiacReading from './ZodiacReading';
import ZodiacSky from './ZodiacSky';
import { getSignById } from './signs';
import {
  clearHistory,
  findPrevious,
  getUserId,
  loadHistory,
  loadLastBirth,
  saveLastBirth,
  saveRecord,
  type ZodiacRecord,
} from './storage';
import './zodiac.css';

// 담당: 김예진
// 별자리 운세 페이지: 생년월일 입력 → 내 별자리 순위(어제 대비 변동) + 전체·분야별 운세 + 조언·행운 정보
//                    + 12별자리 순위표 + 지난 조회 기록 비교
// 산출 방식은 fortune.ts 맨 위 설명 참고
//
// [AI 사용 표시] 이 파일의 코드는 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

const AREAS: { key: keyof Scores; label: string; icon: string }[] = [
  { key: 'love', label: '애정운', icon: '♡' },
  { key: 'money', label: '금전운', icon: '◎' },
  { key: 'study', label: '학업·일', icon: '✎' },
  { key: 'health', label: '건강운', icon: '✚' },
];


/** 순위 변동 배지: ▲3 / ▼2 / — */
function ChangeBadge({ change, long = false }: { change: number; long?: boolean }) {
  if (change > 0) return <span className="zodiac-change is-up">▲ {change}{long && '계단 상승'}</span>;
  if (change < 0) return <span className="zodiac-change is-down">▼ {-change}{long && '계단 하락'}</span>;
  return <span className="zodiac-change">—{long && ' 변동 없음'}</span>;
}

/** 결과 내용: 화면의 결과 영역과 저장용 카드가 같이 사용 */
function ResultBody({ fortune }: { fortune: Fortune }) {
  // 분야별 운세 중 점수가 가장 높은 분야 하나 (그 분야만 빨간 막대, 같으면 앞쪽)
  const bestKey = AREAS.reduce((best, { key }) => (fortune.scores[key] > fortune.scores[best] ? key : best), AREAS[0].key);
  return (
    <>
      <p className="zodiac-eyebrow">Today's Horoscope</p>
      <p className="zodiac-date">{formatDate(fortune.date)}</p>

      <div className="zodiac-hero">
        <span className="zodiac-symbol" aria-hidden="true">{fortune.sign.symbol}</span>
        <div>
          <p className="zodiac-sign-name">{fortune.sign.name}</p>
          <p className="zodiac-sign-period">{fortune.sign.period}</p>
        </div>
        <div className="zodiac-rank-box">
          <p className="zodiac-rank">
            {fortune.rank}<small>위</small>
          </p>
          <p className="zodiac-yesterday">
            어제 {fortune.yesterdayRank}위 <ChangeBadge change={fortune.change} long />
          </p>
        </div>
      </div>

      <h2 className="zodiac-headline">“{fortune.headline}”</h2>
      <p className="zodiac-message">{fortune.message}</p>

      <h3 className="zodiac-subtitle">분야별 운세 <em>다섯 칸 기준</em></h3>
      <ul className="zodiac-areas">
        {AREAS.map(({ key, label, icon }) => (
          <li key={key} className={key === bestKey ? 'zodiac-area is-best' : 'zodiac-area'}>
            <div className="zodiac-area-head">
              <span className="zodiac-area-label"><span aria-hidden="true">{icon}</span> {label}</span>
              {/* 점수 막대: 가는 선 위에 굵은 먹선 (관상 페이지와 같은 모양) */}
              <i
                className="zodiac-bar"
                aria-hidden="true"
                style={{ '--v': `${fortune.scores[key] * 20}%` } as CSSProperties}
              />
              <b className="zodiac-score" aria-label={`5점 중 ${fortune.scores[key]}점`}>
                {fortune.scores[key]}<small>/5</small>
              </b>
            </div>
            <p>{fortune.areaMessages[key]}</p>
          </li>
        ))}
      </ul>

      <h3 className="zodiac-subtitle">오늘의 조언 <em>하루를 보내는 요령</em></h3>
      <p className="zodiac-advice">{fortune.advice}</p>

      <h3 className="zodiac-subtitle">오늘의 행운 <em>곁에 두면 좋은 것</em></h3>
      <div className="zodiac-lucky">
        <div className="zodiac-lucky-item">
          <span>행운의 색</span>
          <strong>{fortune.luckyColor.emoji} {fortune.luckyColor.name}</strong>
        </div>
        <div className="zodiac-lucky-item">
          <span>행운의 아이템</span>
          <strong>{fortune.luckyItem}</strong>
        </div>
        <div className="zodiac-lucky-item">
          <span>행운의 숫자</span>
          <strong>{fortune.luckyNumber}</strong>
        </div>
        <div className="zodiac-lucky-item">
          <span>오늘의 행동</span>
          <strong>{fortune.luckyAction}</strong>
        </div>
      </div>

      <p className="zodiac-notice">엔터테인먼트 목적의 콘텐츠입니다.</p>
    </>
  );
}

export default function ZodiacPage() {
  const today = todayString();
  const [birth, setBirth] = useState(() => loadLastBirth());
  const [date, setDate] = useState(today);
  const [fortune, setFortune] = useState<Fortune | null>(null);
  const [history, setHistory] = useState<ZodiacRecord[]>(() => loadHistory());
  const [previous, setPrevious] = useState<ZodiacRecord | undefined>();
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false); // 결과를 보여 주기 전 짧은 연출 중인지
  // 연출이 끝나면 결과 맨 위(밤하늘)로 부드럽게 이동
  const finishReading = useCallback(() => {
    setReading(false);
    window.setTimeout(() => document.querySelector('.zodiac-sky')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, []);

  /** "운세 보기" 버튼 */
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!birth) return setError('생년월일을 입력해 주세요.');
    if (birth > today) return setError('생년월일이 미래 날짜예요.');
    if (birth < '1900-01-01') return setError('1900년 이후 날짜를 입력해 주세요.');
    setError('');

    const result = getFortune(birth, date, getUserId());
    // 저장하기 전에 "이전 기록"을 먼저 찾아 둠 (저장 후에 찾으면 방금 기록과 비교하게 됨)
    setPrevious(findPrevious(loadHistory(), birth, date));
    setHistory(saveRecord({ date, birth, signId: result.sign.id, rank: result.rank }));
    saveLastBirth(birth);
    setFortune(result);
    setReading(true);

    // AI 운세 상담에서 쓸 수 있도록 결과 보관함에 저장 (src/features/chatbot/README.md 참고)
    saveFortuneResult({
      kind: 'zodiac',
      title: `${result.sign.name} · ${formatDate(result.date)} ${result.rank}위`,
      summary: result.message,
      topics: {
        love: result.areaMessages.love,
        money: result.areaMessages.money,
        career: result.areaMessages.study,
        health: result.areaMessages.health,
      },
      scores: {
        love: result.scores.love,
        money: result.scores.money,
        career: result.scores.study,
        health: result.scores.health,
      },
    });
  }

  function handleClearHistory() {
    clearHistory();
    setHistory([]);
    setPrevious(undefined);
  }

  const ranking = getDailyRanking(fortune?.date ?? date);

  return (
    <PageLayout title="별자리 운세" desc="생년월일로 보는 오늘의 별자리 운세">
      <form className="zodiac-form" onSubmit={handleSubmit}>
        <label className="zodiac-field">
          <span>생년월일</span>
          <input type="date" value={birth} max={today} min="1900-01-01" onChange={(e) => setBirth(e.target.value)} />
        </label>
        <label className="zodiac-field">
          <span>운세 볼 날짜</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value || today)} />
        </label>
        <button className="btn" type="submit">운세 보기</button>
        <p className="zodiac-form-note">생년월일은 양력으로 넣어 주세요. AI 운세 상담에서도 함께 참고해요.</p>
        {error && <p className="zodiac-error">{error}</p>}
      </form>

      {/* 결과가 나오기 전 짧은 연출: 별이 떠오르고 이어지며 계산 단계를 체크 */}
      {fortune && reading && <ZodiacReading key={`${fortune.birth}-${fortune.date}`} fortune={fortune} onDone={finishReading} />}

      {fortune && !reading && (
        <>
          {/* 밤하늘에서 빛나는 내 별자리 + 볼 수 있는 방향 (p5.js) */}
          <ZodiacSky sign={fortune.sign} date={fortune.date} />

          {/* 이 영역이 이미지로 저장됩니다 (DownloadButton targetId) */}
          <section id="zodiac-result" className="zodiac-result">
            <ResultBody fortune={fortune} />
          </section>

          <Comparison fortune={fortune} previous={previous} />

          <div className="zodiac-actions">
            {/* 휴대폰에서도 같은 크기로 저장되도록 저장용 카드(928×1005 고정)에 같은 내용을 그림 */}
            <DownloadButton
              targetId="zodiac-result"
              card={
                <div className="zodiac-result zodiac-share">
                  <ResultBody fortune={fortune} />
                </div>
              }
            />
            <ShareButton
              text={`오늘 ${fortune.sign.name}는 ${fortune.rank}위 · “${fortune.headline}”`}
              path="/zodiac"
              className="btn zodiac-home-btn"
            />
            {/* 메인 화면이 맨 위부터 보이도록 스크롤을 올린 뒤 이동 */}
            <Link to="/" className="btn zodiac-home-btn" onClick={() => window.scrollTo(0, 0)}>메인으로 가기</Link>
          </div>

          {/* 다른 운세 · AI 상담으로 이어지는 길 (공용 components/NextSteps) */}
          <NextSteps current="zodiac" />
        </>
      )}

      <section className="zodiac-section">
        <p className="zodiac-eyebrow">Ranking</p>
        <h2 className="zodiac-section-title">{formatDate(fortune?.date ?? date)} 별자리 순위</h2>
        <ol className="zodiac-ranking">
          {ranking.map((row) => (
            <li key={row.sign.id} className={row.sign.id === fortune?.sign.id ? 'zodiac-row is-mine' : 'zodiac-row'}>
              <span className="zodiac-row-rank">{row.rank}</span>
              <span className="zodiac-row-symbol" aria-hidden="true">{row.sign.symbol}</span>
              <span className="zodiac-row-name">{row.sign.name}</span>
              <span className="zodiac-row-comment">{row.comment}</span>
              <span className="zodiac-row-change" title={`어제 ${row.yesterdayRank}위`}>
                <ChangeBadge change={row.change} />
              </span>
            </li>
          ))}
        </ol>
        <p className="zodiac-hint">▲▼ 는 어제 순위와 비교한 변동이에요.</p>
      </section>

      {history.length > 0 && (
        <section className="zodiac-section">
          <div className="zodiac-section-head">
            <div>
              <p className="zodiac-eyebrow">History</p>
              <h2 className="zodiac-section-title">내 조회 기록</h2>
            </div>
            <button type="button" className="zodiac-text-btn" onClick={handleClearHistory}>기록 지우기</button>
          </div>
          <ul className="zodiac-history">
            {history.map((r) => (
              <li key={`${r.date}|${r.birth}`}>
                <span>{formatDate(r.date)}</span>
                <span>{getSignById(r.signId)?.name}</span>
                <strong>{r.rank}위</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageLayout>
  );
}

/** 지난번 조회 기록과 순위 비교 (어제가 아니라 "마지막으로 본 날"과 비교) */
function Comparison({ fortune, previous }: { fortune: Fortune; previous?: ZodiacRecord }) {
  if (!previous) {
    return <p className="zodiac-compare">첫 조회예요! 다음에 다시 보면 이번 순위와 비교해 드릴게요.</p>;
  }
  return (
    <p className="zodiac-compare">
      마지막 조회({formatDate(previous.date)}) <strong>{previous.rank}위</strong> → 이번 <strong>{fortune.rank}위</strong>{' '}
      <ChangeBadge change={previous.rank - fortune.rank} long />
    </p>
  );
}
