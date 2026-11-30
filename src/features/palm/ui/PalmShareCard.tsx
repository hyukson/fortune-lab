// 결과 이미지 저장용 카드 (공용 DownloadButton의 card, 928×1005 고정 → 1968×2226 이미지)
// 화면의 결과 중 핵심만: 손 유형 → 손금 그림 + 운세 지표 + 손 모양 → 3대 손금 · 손가락 한 줄 요약
import { useMemo } from 'react';
import P5Canvas from '../../../components/P5Canvas';
import type { PalmResult } from '../analyzePalm';
import { LINE_INFO } from '../config';
import { HAND_TYPES, INDEX_RING_INFO, readingFrame, SIDE_LABEL, THUMB_INFO, type HandChoice } from '../handReading';
import { CONTINUITY_LABEL, CURVE_LABEL, LENGTH_LABEL, LINE_MEANING, typeTitle } from '../reading';
import { createResultSketch } from '../resultSketch';
import { SCORE_INFO, topScore } from '../scores';

type Props = { result: PalmResult; choice: HandChoice };

const PHOTO_W = 300;
const PHOTO_H = 400;

function today() {
  const d = new Date();
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export default function PalmShareCard({ result, choice }: Props) {
  const { image, lines, handCats, scores } = result;
  const handInfo = HAND_TYPES[handCats.type];
  const best = topScore(scores);
  const lineCats = Object.fromEntries(lines.filter((l) => l.cats).map((l) => [l.key, l.cats!]));

  // 사진 + 손금 그림 (결과 화면과 같은 스케치, 카드 크기에 맞춰 작게)
  const sketch = useMemo(
    () =>
      createResultSketch({
        image,
        width: Math.round(Math.min(PHOTO_W, (PHOTO_H * image.width) / image.height)),
        lines: lines.filter((l) => l.found).map((l) => ({ key: l.key, paths: l.paths })),
        palmA: result.hand.points[5],
        palmB: result.hand.points[17],
      }),
    [result, image, lines],
  );

  return (
    <>
      <header>
        <p className="dl-kicker">PALM READING</p>
        <p className="dl-meta">
          {today()} · {SIDE_LABEL[choice.side]} · {readingFrame(choice).title}
        </p>
        <h2 className="dl-title">
          <span className="palm-share-symbol">{handInfo.symbol}</span> {handInfo.name}
        </h2>
        <p className="dl-summary">
          {typeTitle(lineCats)} · {SCORE_INFO[best.key].name}이 가장 돋보이는 손
        </p>
      </header>

      <div className="palm-share-main">
        <div className="palm-share-photo">
          <P5Canvas sketch={sketch} />
        </div>

        <div className="palm-share-side">
          <section>
            <h3 className="dl-label">
              <small>FORTUNE</small>운세 지표
            </h3>
            <ul className="dl-bars">
              {scores.map((s) => (
                <li key={s.key}>
                  <span>{SCORE_INFO[s.key].name}</span>
                  <span className="dl-bar">
                    <span style={{ width: `${s.value}%` }} />
                  </span>
                  <b>{s.value}</b>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="dl-label">
              <small>HAND</small>손 모양
            </h3>
            <div className="dl-box">
              <h4>
                {handInfo.palm} · {handInfo.fingers}
              </h4>
              <p>{handInfo.summary}</p>
              <ul className="dl-chips">
                {handInfo.keywords.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>

      <section>
        <h3 className="dl-label">
          <small>LINES</small>3대 손금 · 손가락
        </h3>
        <div className="palm-share-lines">
          {lines.map((l) => (
            <div key={l.key} className="dl-box">
              <span className="dl-part">
                <span className={`palm-dot palm-dot--${l.key}`} aria-hidden="true" /> {LINE_INFO[l.key].name}
              </span>
              <h4>{LINE_MEANING[l.key]}</h4>
              <p>
                {l.cats
                  ? `길이 ${LENGTH_LABEL[l.cats.length]} · ${CURVE_LABEL[l.cats.curve]} · ${CONTINUITY_LABEL[l.cats.continuity]}`
                  : '사진에서 찾지 못했어요'}
              </p>
            </div>
          ))}
          <div className="dl-box">
            <span className="dl-part">검지 · 약지</span>
            <h4>{INDEX_RING_INFO[handCats.indexRing].name}</h4>
          </div>
          <div className="dl-box">
            <span className="dl-part">엄지</span>
            <h4>{THUMB_INFO[handCats.thumb].name}</h4>
          </div>
        </div>
      </section>

      <p className="dl-note">손 특징점 21개와 손금 3대 선의 길이·곡률·연속성으로 정해진 규칙에 따라 풀이했어요.</p>
    </>
  );
}
