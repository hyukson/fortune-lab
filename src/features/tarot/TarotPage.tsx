// 타로 페이지: ① 주제 선택(HTML) → ② 섞기·고르기·뒤집기(p5 전체화면 캔버스) → ③ 해석 결과(HTML)
// 산출 방식: 78장 덱에서 비복원 무작위 3장 + 정/역방향 → 위치(과거·현재·미래)·주제별 해석 (interpret.ts)
//
// [AI 사용 표시] 이 파일은 Claude(AI)의 도움을 받아 작성했습니다.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageLayout from '../../components/PageLayout';
import P5Canvas from '../../components/P5Canvas';
import { saveTarotResult } from '../chatbot/adapters/saveTarot';
import { DECK } from './deck';
import { interpretReading } from './interpret';
import TarotResult from './TarotResult';
import {
  POSITION_LABELS,
  TOPIC_LABELS,
  clearSession,
  createSession,
  loadSession,
  saveSession,
  type TarotSession,
  type Topic,
} from './storage';
import { previewSketch } from './previewSketch';
import { createTarotSketch } from './tarotSketch';
import './TarotPage.css';

const TOPICS: { value: Topic; desc: string }[] = [
  { value: 'love', desc: '관계와 마음의 흐름' },
  { value: 'money', desc: '재물과 소비의 흐름' },
  { value: 'career', desc: '일과 진로의 방향' },
];

/**
 * 저장된 세션이 어디까지 진행됐는지 한 줄로 설명하는 함수 (이어하기 안내용)
 * [AI 도움: Claude]
 */
function describeProgress(s: TarotSession): string {
  if (s.phase === 'shuffle') return '카드 섞기 전';
  if (s.phase === 'pick') return `카드 ${s.picked.length}/3장 고름`;
  if (s.phase === 'reveal') return `카드 뒤집는 중 (${s.flipped.filter(Boolean).length}/3)`;
  return '3장 모두 확인함';
}

/**
 * (개발용) 주소 값으로 "3장을 다 뒤집은 가짜 세션"을 만드는 함수 → 결과 화면만 바로 확인할 때 사용
 *   cards=카드 id 3개(0~77), rev=역방향 여부 3개(1이면 역방향), topic=love|money|career
 * [AI 도움: Claude]
 */
function createPreviewSession(params: URLSearchParams): TarotSession {
  const topicParam = params.get('topic');
  const topic: Topic = topicParam === 'money' || topicParam === 'career' ? topicParam : 'love';
  const ids = (params.get('cards') ?? '0,40,77').split(',').map((v) => Math.min(77, Math.max(0, Number(v) || 0)));
  const revs = (params.get('rev') ?? '0,1,0').split(',').map((v) => v === '1');
  const s = createSession(topic, params.get('q') ?? '');
  s.order = DECK.map((c) => c.id);
  s.reversed = DECK.map(() => false);
  ids.forEach((id, k) => (s.reversed[id] = revs[k] ?? false));
  s.picked = ids;
  s.flipped = [true, true, true];
  s.phase = 'done';
  return s;
}

/** 사용자가 "동작 줄이기" 설정을 켰는지 확인 */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 브라우저 전체화면 켜기 (아이폰 사파리처럼 지원 안 하면 조용히 넘어감) */
function enterFullscreen() {
  if (document.fullscreenEnabled && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
}

/** 브라우저 전체화면 끄기 */
function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

export default function TarotPage() {
  // 저장된 진행 상황이 있으면 불러와서 시작 (없으면 null)
  const [session, setSession] = useState<TarotSession | null>(() => loadSession());
  // select=주제 선택 화면, ritual=카드 화면, result=해석 결과 화면
  const [view, setView] = useState<'select' | 'ritual' | 'result'>('select');
  const [topic, setTopic] = useState<Topic>(session?.topic ?? 'love');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [askRestart, setAskRestart] = useState(false); // "다시 섞을까요?" 확인 상자를 띄웠는지
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.has('preview'); // #/tarot?preview=1 이면 카드 디자인 미리보기

  // p5 스케치가 "최신 세션"을 읽을 수 있도록 ref에 항상 담아 둠
  const sessionRef = useRef(session);
  sessionRef.current = session;

  /**
   * p5 스케치는 한 번만 만듭니다 (매번 새로 만들면 캔버스가 계속 다시 생김).
   * - getInitial: 캔버스가 새로 열릴 때마다 최신 세션에서 시작 (이어하기)
   * - onChange: 카드를 고르거나 뒤집을 때마다 localStorage에 저장
   * [AI 도움: Claude]
   */
  const sketch = useMemo(
    () =>
      createTarotSketch({
        getInitial: () => sessionRef.current!,
        onChange: (next) => {
          saveSession(next);
          if (next.phase === 'done') saveTarotResult(next); // AI 운세 상담에서 쓰도록 결과 저장 (김예진 추가, src/features/chatbot 참고)
          setSession(next);
        },
        reducedMotion: prefersReducedMotion(),
      }),
    [],
  );

  // 전체화면 상태가 바뀌면(ESC 키 포함) 버튼 글자를 맞춤
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // 카드 화면에서는 뒤쪽 페이지가 스크롤되지 않게 막음
  useEffect(() => {
    if (view !== 'ritual') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [view]);

  // 페이지를 떠나면 전체화면 해제
  useEffect(() => exitFullscreen, []);

  /**
   * 새 리딩 시작: 새 세션을 만들어 저장하고 카드 화면으로 이동.
   * 버튼을 누른 순간(사용자 동작)에만 전체화면을 요청할 수 있어서 여기서 같이 켭니다.
   * [AI 도움: Claude]
   */
  function startNew(t: Topic, q: string) {
    const s = createSession(t, q);
    saveSession(s);
    setSession(s);
    setView('ritual');
    enterFullscreen();
  }

  /** 저장된 리딩 이어하기 */
  function resume() {
    setView('ritual');
    enterFullscreen();
  }

  /** 카드 화면 → 주제 선택 화면 (진행 상황은 저장된 채로 남음) */
  function leave() {
    exitFullscreen();
    setView('select');
  }

  /** 카드 화면 → 해석 결과 화면 (3장을 모두 뒤집었을 때만 가능) */
  function showResult() {
    exitFullscreen();
    setView('result');
    window.scrollTo(0, 0);
  }

  /** 결과 화면 → 주제 선택 화면 (새 리딩을 고를 수 있게) */
  function goToSelect() {
    setView('select');
    window.scrollTo(0, 0);
  }

  /**
   * 같은 주제로 처음부터 다시 섞기 (확인 상자에서 "다시 섞기"를 눌렀을 때)
   * 브라우저 기본 확인 창(window.confirm)은 뜨는 순간 전체화면이 풀려서,
   * 카드 화면 안에 직접 만든 확인 상자를 씁니다.
   * [AI 도움: Claude]
   */
  function restart() {
    setAskRestart(false);
    if (session) startNew(session.topic, session.question);
  }

  /** 저장된 리딩 지우기 */
  function discard() {
    clearSession();
    setSession(null);
  }

  // ── (개발용) 결과 화면 미리보기: #/tarot?preview=result&cards=0,40,77&rev=0,1,0&topic=career ──
  if (searchParams.get('preview') === 'result') {
    const sample = createPreviewSession(searchParams);
    const r = interpretReading(sample);
    return (
      <PageLayout title="타로 결과 (미리보기)" desc="개발용: 주소의 cards·rev·topic 값을 바꿔 확인">
        {r && <TarotResult reading={r} onNewReading={() => {}} />}
      </PageLayout>
    );
  }

  // ── (개발용) 카드 디자인 미리보기 ──
  if (isPreview) {
    return (
      <div className="tarot-stage">
        <P5Canvas sketch={previewSketch} />
        <Link to="/tarot" className="tarot-ghost-btn tarot-preview-close">
          닫기
        </Link>
      </div>
    );
  }

  // ── ② 카드 화면 (p5 전체화면 캔버스 + 위쪽 버튼 줄) ──
  if (view === 'ritual' && session) {
    return (
      <div className="tarot-stage">
        {/* key가 바뀌면(=새 리딩) 캔버스를 새로 만듦 */}
        <P5Canvas key={session.id} sketch={sketch} />
        <div className="tarot-topbar">
          <button type="button" className="tarot-ghost-btn" onClick={leave}>
            ← 나가기
          </button>
          <p className="tarot-topbar-title">
            <strong>{TOPIC_LABELS[session.topic]}</strong>
            {session.question && <span> · {session.question}</span>}
          </p>
          <div className="tarot-topbar-actions">
            {session.phase === 'done' && (
              <button type="button" className="btn tarot-topbar-result" onClick={showResult}>
                해석 보기
              </button>
            )}
            <button type="button" className="tarot-ghost-btn" onClick={() => setAskRestart(true)}>
              다시 섞기
            </button>
            {document.fullscreenEnabled && (
              <button
                type="button"
                className="tarot-ghost-btn"
                onClick={isFullscreen ? exitFullscreen : enterFullscreen}
              >
                {isFullscreen ? '전체화면 끄기' : '전체화면'}
              </button>
            )}
          </div>
        </div>

        {/* "다시 섞기" 확인 상자 (화면 안에 그려서 전체화면이 유지됨) */}
        {askRestart && (
          <div className="tarot-confirm-backdrop" onClick={() => setAskRestart(false)}>
            <div
              className="tarot-confirm"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="tarot-confirm-title"
              onClick={(e) => e.stopPropagation()}
            >
              <p id="tarot-confirm-title">지금 리딩을 지우고 처음부터 다시 섞을까요?</p>
              <div className="tarot-confirm-actions">
                <button type="button" className="tarot-ghost-btn" onClick={() => setAskRestart(false)} autoFocus>
                  취소
                </button>
                <button type="button" className="btn" onClick={restart}>
                  다시 섞기
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── ③ 해석 결과 화면 ──
  const reading = session?.phase === 'done' ? interpretReading(session) : null;
  if (view === 'result' && reading) {
    return (
      <PageLayout title="타로 결과" desc="세 장의 카드가 들려주는 이야기">
        <TarotResult reading={reading} onNewReading={goToSelect} />
      </PageLayout>
    );
  }

  // ── ① 주제 선택 화면 ──
  return (
    <PageLayout title="타로" desc="카드 3장으로 보는 타로 리딩">
      {session && (
        <section className="tarot-resume">
          <h2>진행 중인 리딩이 있어요</h2>
          <p>
            주제: <strong>{TOPIC_LABELS[session.topic]}</strong>
            {session.question && ` · "${session.question}"`} — {describeProgress(session)}
          </p>
          {session.phase === 'done' && (
            <ul className="tarot-resume-cards">
              {session.picked.map((id, k) => (
                <li key={id}>
                  {POSITION_LABELS[k]}: {DECK[id].nameKo} ({session.reversed[id] ? '역방향' : '정방향'})
                </li>
              ))}
            </ul>
          )}
          <div className="tarot-resume-actions">
            {reading ? (
              <button type="button" className="btn" onClick={showResult}>
                결과 보기
              </button>
            ) : (
              <button type="button" className="btn" onClick={resume}>
                이어서 하기
              </button>
            )}
            <button type="button" className="tarot-ghost-btn" onClick={discard}>
              기록 지우기
            </button>
          </div>
        </section>
      )}

      <section className="tarot-select">
        <h2>어떤 고민이 있나요?</h2>
        <div className="tarot-topics" role="radiogroup" aria-label="고민 주제">
          {TOPICS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={topic === t.value}
              className={`tarot-topic${topic === t.value ? ' is-active' : ''}`}
              onClick={() => setTopic(t.value)}
            >
              <strong>{TOPIC_LABELS[t.value]}</strong>
              <span>{t.desc}</span>
            </button>
          ))}
        </div>

        <button type="button" className="btn" onClick={() => startNew(topic, '')}>
          {session ? '새로 시작하기' : '카드 섞으러 가기'}
        </button>
        {session && <p className="tarot-note">새로 시작하면 진행 중인 리딩은 사라져요.</p>}
      </section>
    </PageLayout>
  );
}
