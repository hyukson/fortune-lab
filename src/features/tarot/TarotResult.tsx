// 타로 결과 화면: 종합 한 줄 + 카드 3장(그림·키워드·해석) + 미래 카드의 행동 제안
// 결과 저장: 공용 DownloadButton + 저장용 카드(TarotShareCard.tsx)
//
// [AI 사용 표시] 이 파일은 Claude(AI)의 도움을 받아 작성했습니다.

import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type p5 from 'p5';
import P5Canvas from '../../components/P5Canvas';
import { drawCardFront } from './drawCard';
import { ACTION_TITLE, type CardReading, type TarotReading } from './interpret';
import { CANVAS_FONT, PALETTE } from './palette';
import NextSteps from '../../components/NextSteps';
import DownloadButton from '../download/DownloadButton';
import ShareButton from '../download/ShareButton';
import TarotShareCard from './TarotShareCard';

const CARD_W = 132;
const CARD_H = Math.round(CARD_W * 1.62);

/**
 * 카드 한 장의 앞면을 한 번만 그리는 작은 p5 스케치를 만드는 함수 (움직임이 없어서 noLoop)
 * [AI 도움: Claude]
 */
function createCardImageSketch(c: CardReading) {
  return (p: p5) => {
    p.setup = () => {
      p.createCanvas(CARD_W + 8, CARD_H + 8);
      p.textFont(CANVAS_FONT);
      p.noLoop();
    };
    p.draw = () => {
      p.background(...PALETTE.card);
      p.translate(p.width / 2, p.height / 2);
      drawCardFront(p, c.card, CARD_W, CARD_H, c.reversed);
    };
  };
}

/**
 * 카드 한 장의 해석 칸 (왼쪽 카드 그림, 오른쪽 글)
 * [AI 도움: Claude]
 */
function ResultCard({ reading, topic }: { reading: CardReading; topic: TarotReading['topic'] }) {
  // 카드가 바뀔 때만 스케치를 새로 만듦 (매번 만들면 캔버스가 계속 다시 생김)
  const sketch = useMemo(() => createCardImageSketch(reading), [reading]);
  return (
    <article className="tarot-result-card">
      <div className="tarot-result-art">
        <P5Canvas sketch={sketch} />
      </div>
      <div className="tarot-result-body">
        <p className="tarot-result-pos">{reading.position}</p>
        <h3>
          {reading.card.nameKo}
          <span className={reading.reversed ? 'is-rev' : 'is-up'}>{reading.reversed ? '역방향' : '정방향'}</span>
        </h3>
        <ul className="tarot-result-keywords">
          {reading.keywords.map((k) => (
            <li key={k}>#{k}</li>
          ))}
        </ul>
        <p>{reading.text}</p>
        {reading.action && (
          <div className="tarot-result-action">
            <strong>{ACTION_TITLE[topic]}</strong>
            <p>{reading.action}</p>
          </div>
        )}
      </div>
    </article>
  );
}

type Props = {
  reading: TarotReading;
  onNewReading: () => void; // 처음(주제 선택)으로
};

/**
 * 결과 화면 전체
 * [AI 도움: Claude]
 */
export default function TarotResult({ reading, onNewReading }: Props) {
  return (
    <>
      <section id="tarot-result" className="tarot-result">
        <header className="tarot-result-head">
          <p className="tarot-result-topic">
            {reading.topicLabel} 리딩 · 과거 · 현재 · 미래
          </p>
          {reading.question && <p className="tarot-result-question">“{reading.question}”</p>}
          <h2>{reading.summary}</h2>
          <ul className="tarot-result-notes">
            {reading.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </header>

        {reading.cards.map((c) => (
          <ResultCard key={c.position} reading={c} topic={reading.topic} />
        ))}
      </section>

      <div className="tarot-result-actions">
        <DownloadButton targetId="tarot-result" card={<TarotShareCard reading={reading} />} />
        <ShareButton text={`${reading.topicLabel} 타로 결과: ${reading.summary}`} path="/tarot" className="btn tarot-outline-btn" />
        <button type="button" className="btn tarot-outline-btn" onClick={onNewReading}>
          새 리딩 시작하기
        </button>
        {/* 메인 화면이 맨 위부터 보이도록 스크롤을 올린 뒤 이동 (손금·별자리·관상과 같은 버튼) */}
        <Link to="/" className="btn tarot-outline-btn" onClick={() => window.scrollTo(0, 0)}>
          메인으로 가기
        </Link>
      </div>

      {/* 다른 운세 · AI 상담으로 이어지는 길 (공용 components/NextSteps) */}
      <NextSteps current="tarot" />
    </>
  );
}
