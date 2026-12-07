import { Link } from 'react-router-dom';
import { KIND_PATHS, type FortuneKind } from '../features/chatbot/resultStore';
import { useSavedResults } from '../hooks/useSavedResults';

// 결과 화면 맨 아래 "이어서 보기": 다른 운세로 바로 가거나, AI 상담에서 종합 풀이를 받으러 가는 길
// 각 기능의 결과 화면에서 <NextSteps current="face" /> 처럼 한 줄로 사용
type Props = { current: FortuneKind };

const ITEMS: { kind: FortuneKind; title: string; desc: string }[] = [
  { kind: 'palm', title: '손금', desc: '손바닥 사진으로' },
  { kind: 'face', title: '관상', desc: '얼굴 사진으로' },
  { kind: 'zodiac', title: '별자리', desc: '생년월일로' },
  { kind: 'tarot', title: '타로', desc: '카드 세 장으로' },
];

/** 다른 페이지로 갈 때 맨 위부터 보이게 */
const toTop = () => window.scrollTo(0, 0);

export default function NextSteps({ current }: Props) {
  const saved = useSavedResults();
  const others = ITEMS.filter((item) => item.kind !== current);
  const doneCount = ITEMS.filter((item) => saved[item.kind]).length;

  return (
    <nav className="next-steps" aria-label="이어서 보기">
      <h3 className="next-steps-title">
        이어서 보기 <em>네 가지 중 {doneCount}가지를 봤어요</em>
      </h3>
      <ul className="next-steps-list">
        {others.map((item) => (
          <li key={item.kind}>
            <Link to={KIND_PATHS[item.kind]} className="next-steps-item" onClick={toTop}>
              <strong>
                {item.title}
                {saved[item.kind] && <span className="next-steps-done">봤음</span>}
              </strong>
              <span>{saved[item.kind] ? '다시 보기' : item.desc} →</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/" state={{ focus: 'chatbot' }} className="next-steps-chat">
        <span>
          <strong>AI 운세 상담</strong> 지금까지 본 결과를 모아 종합 풀이를 받아 보세요
        </span>
        <span aria-hidden="true">→</span>
      </Link>
    </nav>
  );
}
