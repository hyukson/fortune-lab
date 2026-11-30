// 결과 이미지 저장용 카드 (공용 DownloadButton의 card, 928×1005 고정 → 1968×2226 이미지)
// 처음 구성: 장혁수 (공용 카드 통일) · 세부 내역 추가: 오예은
// 손 유형 → 손금 그림 + 운세 지표(점수 이유) → 3대 손금 풀이 → 손 모양 · 손가락 풀이
// 카드 높이가 고정이라 글이 넘치면 잘려요. 문장을 늘릴 때는 저장 이미지를 꼭 확인하세요.
import { useMemo } from 'react';
import P5Canvas from '../../../components/P5Canvas';
import type { PalmResult } from '../analyzePalm';
import { LINE_INFO } from '../config';
import { HAND_TYPES, INDEX_RING_INFO, readingFrame, SIDE_LABEL, THUMB_INFO, type HandChoice } from '../handReading';
import { CONTINUITY_LABEL, CURVE_LABEL, LENGTH_LABEL, LINE_MEANING, lineReading, typeTitle } from '../reading';
import { createResultSketch } from '../resultSketch';
import { SCORE_INFO, topScore } from '../scores';

type Props = { result: PalmResult; choice: HandChoice };

const PHOTO_W = 236;
const PHOTO_H = 300;

function today() {
  const d = new Date();
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export default function PalmShareCard({ result, choice }: Props) {
  const { image, lines, handCats, handMetrics, scores } = result;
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
    <div className="palm-share">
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

        <section>
          <h3 className="dl-label">
            <small>FORTUNE</small>운세 지표
          </h3>
          <ul className="dl-bars palm-share-bars">
            {scores.map((s) => (
              <li key={s.key}>
                <span>{SCORE_INFO[s.key].name}</span>
                <span className="dl-bar">
                  <span style={{ width: `${s.value}%` }} />
                </span>
                <b>{s.value}</b>
                <small>{s.reasons.length ? s.reasons.join(' · ') : '기본 점수'}</small>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <h3 className="dl-label">
          <small>LINES</small>3대 손금
        </h3>
        <div className="palm-share-grid">
          {lines.map((l) => (
            <div key={l.key} className="dl-box">
              <span className="dl-part">
                <span className={`palm-dot palm-dot--${l.key}`} aria-hidden="true" /> {LINE_INFO[l.key].name} ·{' '}
                {LINE_MEANING[l.key]}
              </span>
              {l.cats ? (
                <>
                  <h4>
                    길이 {LENGTH_LABEL[l.cats.length]} · {CURVE_LABEL[l.cats.curve]} · {CONTINUITY_LABEL[l.cats.continuity]}
                  </h4>
                  <p className="palm-share-reading">{lineReading(l.key, l.cats)}</p>
                </>
              ) : (
                <p className="palm-share-reading">사진에서 이 선을 찾지 못했어요.</p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="dl-label">
          <small>HAND</small>손 모양 · 손가락
        </h3>
        <div className="palm-share-grid">
          <div className="dl-box">
            <span className="dl-part">
              손 모양 · {handInfo.palm} · {handInfo.fingers}
            </span>
            <p className="palm-share-reading">{handInfo.reading}</p>
          </div>
          <div className="dl-box">
            <span className="dl-part">검지 ÷ 약지 {handMetrics.indexRing.toFixed(2)}</span>
            <h4>{INDEX_RING_INFO[handCats.indexRing].name}</h4>
            <p className="palm-share-reading">{INDEX_RING_INFO[handCats.indexRing].reading}</p>
          </div>
          <div className="dl-box">
            <span className="dl-part">엄지 ÷ 검지 {handMetrics.thumbRatio.toFixed(2)}</span>
            <h4>{THUMB_INFO[handCats.thumb].name}</h4>
            <p className="palm-share-reading">{THUMB_INFO[handCats.thumb].reading}</p>
          </div>
        </div>
      </section>

      <p className="dl-note">손 특징점 21개와 손금 3대 선의 길이·곡률·연속성으로 정해진 규칙에 따라 풀이했어요.</p>
    </div>
  );
}
