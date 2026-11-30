// 결과 이미지 저장용 카드 (공용 DownloadButton의 card, 928×1005 고정 → 1968×2226 이미지)
// 화면의 결과 중 핵심만: 종합 한 줄 → 카드 3장(그림·이름·키워드·해석) → 미래 카드의 행동 제안
//
// [AI 사용 표시] Claude(AI)가 작성 (AI 사용 비율: 약 100%)

import { useMemo } from 'react';
import type p5 from 'p5';
import P5Canvas from '../../components/P5Canvas';
import { drawCardFront } from './drawCard';
import { ACTION_TITLE, type CardReading, type TarotReading } from './interpret';
import { CANVAS_FONT } from './palette';

const CARD_W = 168;
const CARD_H = Math.round(CARD_W * 1.62);

function cardSketch(c: CardReading) {
  return (p: p5) => {
    p.setup = () => {
      p.createCanvas(CARD_W + 8, CARD_H + 8);
      p.textFont(CANVAS_FONT);
      p.noLoop();
    };
    p.draw = () => {
      p.clear(); // 투명 배경
      p.translate(p.width / 2, p.height / 2);
      drawCardFront(p, c.card, CARD_W, CARD_H, c.reversed);
    };
  };
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export default function TarotShareCard({ reading }: { reading: TarotReading }) {
  const sketches = useMemo(() => reading.cards.map(cardSketch), [reading]);
  const action = reading.cards.find((c) => c.action)?.action;

  return (
    <>
      <header>
        <p className="dl-kicker">TAROT READING</p>
        <p className="dl-meta">
          {today()} · {reading.topicLabel} 리딩 · 과거 · 현재 · 미래
        </p>
        {reading.question && <p className="tarot-share-question">“{reading.question}”</p>}
        <h2 className="dl-title tarot-share-title">{reading.summary}</h2>
        {reading.notes.map((n) => (
          <p key={n} className="tarot-share-note">
            {n}
          </p>
        ))}
      </header>

      <div className="tarot-share-spread">
        {reading.cards.map((c, i) => (
          <article key={c.position} className="tarot-share-card">
            <p className="tarot-share-pos">{c.position}</p>
            <P5Canvas sketch={sketches[i]} />
            <h3>
              {c.card.nameKo} <small>{c.reversed ? '역방향' : '정방향'}</small>
            </h3>
            <ul className="dl-chips">
              {c.keywords.map((k) => (
                <li key={k}>#{k}</li>
              ))}
            </ul>
            <p className="tarot-share-text">{c.text}</p>
          </article>
        ))}
      </div>

      {action && (
        <div className="dl-box tarot-share-action">
          <h4>💡 {ACTION_TITLE[reading.topic]}</h4>
          <p>{action}</p>
        </div>
      )}

      <p className="dl-note">78장 중 무작위로 고른 3장과 정/역방향에 따라 정해진 해석이에요.</p>
    </>
  );
}
