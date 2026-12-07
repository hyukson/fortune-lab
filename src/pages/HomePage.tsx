import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import ChatbotSection from '../features/chatbot/ChatbotSection'; // AI 운세 상담 (김예진)
import type { FortuneKind } from '../features/chatbot/resultStore';
import { useSavedResults } from '../hooks/useSavedResults';
import AllResultsSave from '../features/download/AllResultsSave'; // 네 가지 결과 한 장으로 보기·저장 (장진영)
import './HomePage.css';

// 메인 페이지 (디자인 콘셉트 "한지와 인주")
// 위쪽 줄 → 큰 제목 + 붉은 도장 → 기능 목록(一二三四 한 줄씩) → AI 운세 상담

const MENUS: { to: string; kind: FortuneKind; no: string; title: string; desc: string }[] = [
  { to: '/palm', kind: 'palm', no: '一', title: '손금', desc: '손바닥의 세 줄기 선으로 읽는 타고난 흐름' },
  { to: '/face', kind: 'face', no: '二', title: '관상', desc: '얼굴의 비율과 삼정으로 읽는 기운' },
  { to: '/zodiac', kind: 'zodiac', no: '三', title: '별자리', desc: '태어난 날의 별이 전하는 오늘 하루' },
  { to: '/tarot', kind: 'tarot', no: '四', title: '타로', desc: '일흔여덟 장에서 뽑은 세 장의 이야기' },
];

function today() {
  const d = new Date();
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`;
}

export default function HomePage() {
  const saved = useSavedResults();
  const location = useLocation();

  // 결과 화면의 "AI 상담에서 종합 풀이 받기"로 왔으면 상담 칸으로 바로 스크롤
  useEffect(() => {
    if ((location.state as { focus?: string } | null)?.focus !== 'chatbot') return;
    const id = window.setTimeout(() => {
      document.querySelector('.chatbot')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
    return () => window.clearTimeout(id);
  }, [location.state]);

  const doneCount = MENUS.filter((m) => saved[m.kind]).length;

  return (
    <main className="home">
      <div className="home-top">
        <span>運勢硏究所 · 운세연구소</span>
        <span>{today()}</span>
      </div>

      <section className="home-hero">
        <div>
          <h1 className="home-title">
            운세
            <br />
            연구소
            <span className="home-seal" aria-hidden="true">
              運勢
              <br />
              硏究
            </span>
          </h1>
          <p className="home-lead">
            손과 얼굴, 별과 카드에 적힌 것을 읽어 드립니다. 사진은 어디에도 보내지 않고, 이 화면 안에서만 풀이합니다.
          </p>
        </div>
        <p className="home-vertical" aria-hidden="true">
          손금 · 관상 · 별자리 · 타로
        </p>
      </section>

      <nav className="home-menu" aria-label="운세 메뉴">
        {MENUS.map((menu, i) => {
          const result = saved[menu.kind];
          return (
            <Link
              key={menu.to}
              to={menu.to}
              className={`home-row${result ? ' is-done' : ''}`}
              style={{ animationDelay: `${0.1 + i * 0.07}s` }}
            >
              <span className="home-no">{menu.no}</span>
              <span className="home-name">
                {menu.title}
                {/* 이미 본 운세에는 붉은 도장 */}
                {result && (
                  <span className="home-done" title="이미 본 운세">
                    完
                  </span>
                )}
              </span>
              <span className="home-desc">
                {result ? (
                  <>
                    <span className="home-desc-label">지난 결과</span> {result.title}
                  </>
                ) : (
                  menu.desc
                )}
              </span>
              <span className="home-go" aria-hidden="true">→</span>
            </Link>
          );
        })}
      </nav>
      {doneCount > 0 && (
        <p className="home-progress">
          네 가지 중 <b>{doneCount}</b>가지를 봤어요
          {doneCount < MENUS.length ? ' · 모두 보면 AI 상담이 더 자세해져요' : ' · 아래 AI 상담에서 종합 풀이를 받아 보세요'}
        </p>
      )}
      {/* 본 결과가 있으면: 네 가지 결과를 팝업으로 미리 본 뒤 이미지 한 장으로 저장 (src/features/download/AllResultsSave.tsx) */}
      {doneCount > 0 && (
        <div className="all-save">
          <AllResultsSave saved={saved} />
        </div>
      )}

      <ChatbotSection />

      <p className="home-note">모든 분석은 브라우저 안에서만 이루어져요 · 엔터테인먼트 목적의 콘텐츠입니다</p>
    </main>
  );
}
