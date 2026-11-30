// 결과 이미지 저장용 카드 (공용 DownloadButton의 card, 928×1005 고정 → 1968×2226 이미지)
// 화면의 결과 중 핵심만: 종합 한 줄 → 카드 3장(그림·이름·키워드·해석) → 미래 카드의 행동 제안 → 리딩 구성 요약
//
// [AI 사용 표시] 이 파일은 Claude(AI)의 도움을 받아 작성했습니다.

import { useMemo } from 'react';
import type p5 from 'p5';
import P5Canvas from '../../components/P5Canvas';
import type { Suit } from './deck';
import { drawCardFront } from './drawCard';
import { ACTION_TITLE, type CardReading, type TarotReading } from './interpret';
import { CANVAS_FONT } from './palette';

const CARD_W = 172;

/** 슈트 → [원소 이름, 뜻] */
const SUIT_ELEMENT: Record<Suit, [string, string]> = {
  wands: ['불 · 완드', '열정과 행동이 중심'],
  cups: ['물 · 컵', '감정과 관계가 중심'],
  swords: ['공기 · 소드', '생각과 결정이 중심'],
  pentacles: ['흙 · 펜타클', '돈과 현실이 중심'],
};

/**
 * 뽑힌 3장의 "구성"을 세 칸으로 요약 (메이저 장수 / 정·역방향 / 중심 원소)
 * 저장 이미지 아래쪽 빈 공간을 채우면서, 리딩 전체 성격을 한눈에 보여 줌
 * [AI 도움: Claude]
 */
function readingProfile(reading: TarotReading): { label: string; value: string; desc: string }[] {
  const cards = reading.cards;
  const majors = cards.filter((c) => c.card.arcana === 'major').length;
  const rev = cards.filter((c) => c.reversed).length;

  // 마이너 카드 중 가장 많이 나온 슈트 (2장 이상일 때만 "중심"으로 봄)
  const count = new Map<Suit, number>();
  for (const c of cards) if (c.card.suit) count.set(c.card.suit, (count.get(c.card.suit) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  let element: [string, string];
  if (majors === 3) element = ['메이저 아르카나', '삶의 큰 흐름이 중심'];
  else if (top && top[1] >= 2) element = SUIT_ELEMENT[top[0]];
  else if (top && majors === 2) element = SUIT_ELEMENT[top[0]];
  else element = ['고르게 섞임', '여러 영역이 함께 움직여요'];

  return [
    {
      label: '메이저 아르카나',
      value: `${majors} / 3장`,
      desc: majors >= 2 ? '큰 흐름이 움직이는 리딩' : majors === 1 ? '큰 흐름과 일상이 섞인 리딩' : '일상의 구체적인 일에 대한 리딩',
    },
    {
      label: '정방향 · 역방향',
      value: `정 ${3 - rev} · 역 ${rev}`,
      desc: rev === 0 ? '막힘 없이 순조로운 흐름' : rev === 1 ? '한 부분만 점검하면 돼요' : '멈춰서 점검하고 정리할 때',
    },
    { label: '중심 원소', value: element[0], desc: element[1] },
  ];
}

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

      <section>
        <h3 className="dl-label tarot-share-profile-head">
          <small>PROFILE</small> 이번 리딩의 구성
        </h3>
        <ul className="tarot-share-profile">
          {readingProfile(reading).map((item) => (
            <li key={item.label} className="dl-box">
              <span className="dl-part">{item.label}</span>
              <strong>{item.value}</strong>
              <p>{item.desc}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="dl-note">78장 중 무작위로 고른 3장과 정/역방향에 따라 정해진 해석이에요.</p>
    </>
  );
}
