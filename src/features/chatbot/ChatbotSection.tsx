import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AI_ENABLED, getReply, greeting, suggestions, type ChatMessage } from './replies';
import {
  KIND_LABELS,
  KIND_PATHS,
  RESULTS_CHANGED,
  clearFortuneResults,
  loadFortuneResults,
  saveFortuneResult,
  type FortuneKind,
  type FortuneResult,
} from './resultStore';
import './chatbot.css';

// 담당: 김예진
// 메인 페이지 맨 아래 "AI 운세 상담" 채팅 칸
//  - 사용자가 본 테스트 결과(손금·관상·별자리·타로)를 보관함에서 불러와 상담에 사용
//  - 답변 로직은 replies.ts의 getReply() 하나에 모여 있음 → AI 연결 시 그 함수만 교체
//
// [AI 사용 표시] 이 파일의 코드는 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

const TYPING_DELAY = 600; // 답변 전 "입력 중..." 표시 시간(ms)
const KINDS: FortuneKind[] = ['palm', 'face', 'zodiac', 'tarot'];

export default function ChatbotSection() {
  const [results, setResults] = useState<FortuneResult[]>(() => loadFortuneResults());
  const [messages, setMessages] = useState<ChatMessage[]>(() => [greeting(loadFortuneResults())]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // 다른 탭에서 테스트를 보고 오거나 결과가 바뀌면 다시 불러옴
  useEffect(() => {
    const reload = () => {
      const next = loadFortuneResults();
      setResults(next);
      // 아직 대화를 시작하지 않았다면 인사말도 새 결과에 맞게 바꿈
      setMessages((prev) => (prev.length === 1 ? [greeting(next)] : prev));
    };
    window.addEventListener(RESULTS_CHANGED, reload);
    window.addEventListener('storage', reload);
    window.addEventListener('focus', reload);
    return () => {
      window.removeEventListener(RESULTS_CHANGED, reload);
      window.removeEventListener('storage', reload);
      window.removeEventListener('focus', reload);
    };
  }, []);

  // 새 메시지가 오면 채팅창 안에서만 스크롤 (페이지 전체는 움직이지 않음)
  //  - 봇의 답변: 길어도 운세 풀이부터 읽을 수 있게 답변의 첫 줄이 보이도록
  //  - 내 질문·입력 중 표시: 맨 아래로
  useEffect(() => {
    const list = listRef.current;
    const last = list?.lastElementChild;
    if (!list || !last) return;
    const isReply = !typing && messages.length > 1 && messages[messages.length - 1].role === 'bot';
    list.scrollTop = isReply
      ? list.scrollTop + last.getBoundingClientRect().top - list.getBoundingClientRect().top - 14
      : list.scrollHeight;
  }, [messages, typing]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || typing) return;
    const next: ChatMessage[] = [...messages, { role: 'user', text: question }];
    setMessages(next);
    setInput('');
    setTyping(true);
    try {
      const [reply] = await Promise.all([getReply(next, results), new Promise((r) => setTimeout(r, TYPING_DELAY))]);
      setMessages((prev) => [...prev, reply]);
    } catch {
      setMessages((prev) => [...prev, { role: 'bot', text: '앗, 답변을 만드는 중에 문제가 생겼어요. 다시 한 번 물어봐 주세요.' }]);
    } finally {
      setTyping(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function handleClear() {
    clearFortuneResults();
    setMessages([greeting([])]);
  }

  return (
    <section className="chatbot" aria-labelledby="chatbot-title">
      <header className="chatbot-head">
        <h2 id="chatbot-title">AI 운세 상담</h2>
        <span className="chatbot-badge">베타</span>
      </header>

      {/* 불러온 테스트 결과 현황 — 안 본 테스트는 누르면 그 페이지로 이동 */}
      <div className="chatbot-status">
        <span className="chatbot-status-label">불러온 결과</span>
        {KINDS.map((kind) => {
          const done = results.find((r) => r.kind === kind);
          return done ? (
            <span key={kind} className="chatbot-chip is-done" title={done.title}>
              ✓ {KIND_LABELS[kind]}
            </span>
          ) : (
            <Link key={kind} to={KIND_PATHS[kind]} className="chatbot-chip">
              + {KIND_LABELS[kind]}
            </Link>
          );
        })}
        {results.length > 0 && (
          <button type="button" className="chatbot-clear" onClick={handleClear}>
            결과 지우기
          </button>
        )}
        {import.meta.env.DEV && <DemoButtons />}
      </div>

      <div className="chatbot-list" ref={listRef} aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`chatbot-msg is-${m.role}`}>
            <p>{m.text}</p>
            {m.link && (
              <Link to={m.link.to} className="chatbot-link">
                {m.link.label} →
              </Link>
            )}
          </div>
        ))}
        {typing && (
          <div className="chatbot-msg is-bot chatbot-typing" aria-label="답변 입력 중">
            <span />
            <span />
            <span />
          </div>
        )}
      </div>

      <div className="chatbot-suggestions">
        {suggestions(results).map((s) => (
          <button key={s} type="button" onClick={() => send(s)} disabled={typing}>
            {s}
          </button>
        ))}
      </div>

      <form className="chatbot-form" onSubmit={handleSubmit}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="어떤 고민이든 적어 보세요 (예: 친구랑 싸웠어요)"
          aria-label="상담 메시지 입력"
          maxLength={500}
        />
        <button className="btn" type="submit" disabled={!input.trim() || typing}>
          보내기
        </button>
      </form>
      <p className="chatbot-note">
        {AI_ENABLED
          ? 'AI(Claude)가 본 테스트 결과를 바탕으로 답해요 · 질문과 테스트 결과가 AI 서버로 전송돼요 · 엔터테인먼트 목적의 콘텐츠입니다'
          : '아직 AI가 아니라 준비된 문장으로 답하는 베타 버전이에요 · 엔터테인먼트 목적의 콘텐츠입니다'}
      </p>
    </section>
  );
}

/**
 * [개발용] 결과에 따라 상담이 달라지는지 비교해 보는 예시 버튼 2개 (손금·관상·타로 결과를 바꿈)
 * npm run dev 에서만 보이고, 배포된 사이트(npm run build)에는 나타나지 않음
 */
const DEMOS: { label: string; results: FortuneResult[] }[] = [
  {
    label: '예시: 좋은 결과',
    results: [
      {
        kind: 'palm',
        title: '[예시] 바람의 손 · 지구력형 · 균형형 · 표현형',
        summary: '궁금한 게 많고 말과 글로 생각을 정리하는 데 강해요.',
        topics: {
          love: '애정 표현이 풍부하고 주변 사람을 잘 챙겨요. 따뜻하고 배려 깊은 마음을 가졌어요.',
          career: '생각과 행동의 균형이 잘 잡혀 있어요. 한 가지 일을 끝까지 해내는 편이에요.',
          health: '지구력이 좋아서 오래 꾸준히 해내는 일에 강해요.',
          social: '궁금한 게 많고 말과 글로 생각을 정리하는 데 강해요. 새로운 사람과도 금방 대화가 통하는 편이에요.',
          money: '재물운에 도움이 되는 특징(긴 두뇌선, 긴 엄지)이 있어요.',
        },
        scores: { love: 4, money: 4, career: 4, health: 4, social: 5 },
      },
      {
        kind: 'face',
        title: '[예시] 사람이 따르는 인복상',
        summary: '너른 품으로 사람을 모으고 귀인을 만나는 기운이 가장 두드러져요.',
        topics: {
          love: '애정운을 든든하게 갖춘 얼굴이에요.',
          money: '재물운을 든든하게 갖춘 얼굴이에요.',
          career: '직업운을 든든하게 갖춘 얼굴이에요.',
          health: '건강운을 든든하게 갖춘 얼굴이에요.',
          social: '너른 품으로 사람을 모으고 귀인을 만나는 기운이 가장 두드러져요.',
        },
        scores: { love: 4, money: 4, career: 4, health: 4, social: 5 },
      },
      {
        kind: 'tarot',
        title: '[예시] 연애 리딩 · 과거 여사제, 현재 별, 미래 바보',
        summary: '직관에서 희망으로 이어진 흐름이 새로운 시작으로 향하고 있어요. 세 장 모두 정방향이라 전체 흐름이 순조로운 편이에요.',
        topics: {
          love: '앞으로 마음의 흐름은 두려움 없이 새로운 길로 첫발을 내딛는 쪽으로 움직일 가능성이 커요. 작은 것 하나를 오늘 바로 시작해 보세요.',
        },
        flow: 4,
      },
    ],
  },
  {
    label: '예시: 조심할 결과',
    results: [
      {
        kind: 'palm',
        title: '[예시] 흙의 손 · 집중형 · 논리형 · 담백형',
        summary: '말보다 행동으로 보여 주는 타입이에요.',
        topics: {
          love: '감정을 담백하고 차분하게 표현하는 편이에요. 연애에서도 차분하고 이성적인 편이에요.',
          career: '현실적이고 논리적으로 생각하는 편이에요. 관심사가 바뀌며 방향을 다시 정할 수 있어요.',
          health: '짧은 시간에 힘을 집중하는 타입이에요.',
          social: '말보다 행동으로 보여 주는 타입이에요. 주변 사람들이 기대기 좋은 든든한 사람으로 풀이돼요.',
        },
        scores: { love: 2, money: 2, career: 2, health: 2, social: 2 },
      },
      {
        kind: 'face',
        title: '[예시] 뜻을 이루는 관록상',
        summary: '뜻을 세우면 끝까지 밀고 나가는 기운이 가장 두드러져요.',
        topics: {
          love: '애정운은 다른 기운에 비해 조용한 편이라, 꾸준한 노력으로 채워 가면 좋아요.',
          money: '재물운은 다른 기운에 비해 조용한 편이라, 꾸준한 노력으로 채워 가면 좋아요.',
          career: '뜻을 세우면 끝까지 밀고 나가는 기운이 가장 두드러져요.',
          health: '건강운은 다른 기운에 비해 조용한 편이라, 꾸준한 노력으로 채워 가면 좋아요.',
          social: '대인운은 다른 기운에 비해 조용한 편이라, 꾸준한 노력으로 채워 가면 좋아요.',
        },
        scores: { love: 2, money: 2, career: 4, health: 2, social: 2 },
      },
      {
        kind: 'tarot',
        title: '[예시] 연애 리딩 · 과거 여사제(역방향), 현재 별(역방향), 미래 바보(역방향)',
        summary: '혼란에서 실망으로 이어진 흐름이 무모함으로 향하고 있어요. 역방향 카드가 많아, 서두르기보다 멈춰서 점검하고 정리하면 좋은 때예요.',
        topics: {
          love: '앞으로 마음의 흐름은 들뜬 마음에 발밑을 살피지 못하는 쪽으로 움직일 가능성이 커요. 움직이기 전에 꼭 필요한 것 세 가지만 적어 보고 하나씩 확인해 보세요.',
        },
        flow: 2,
      },
    ],
  },
];

function DemoButtons() {
  return DEMOS.map((demo) => (
    <button
      key={demo.label}
      type="button"
      className="chatbot-clear"
      onClick={() => demo.results.forEach(saveFortuneResult)}
      title="개발 중에만 보이는 버튼"
    >
      [개발용] {demo.label}
    </button>
  ));
}
