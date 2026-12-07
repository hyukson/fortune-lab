import type { Analysis } from '../types';
import FaceCanvas from './FaceCanvas';

// 결과 이미지 저장용 카드 (DownloadButton의 card, 928×1005 고정)
// 화면의 결과 중 핵심만: 대표 유형 → 얼굴 측정 그림 + 운세 지표 + 삼정 → 부위별 한 줄 요약
type Props = { analysis: Extract<Analysis, { ok: true }> };

const SAMJEONG_PARTS = [
  { key: 'upper', name: '상정', age: '초년' },
  { key: 'middle', name: '중정', age: '중년' },
  { key: 'lower', name: '하정', age: '말년' },
] as const;

function today() {
  const d = new Date();
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export default function FaceShareCard({ analysis }: Props) {
  const { reading } = analysis;
  const best = Math.max(...reading.scores.map((s) => s.score)); // 가장 높은 지표만 붉은색
  return (
    <>
      <header>
        <p className="dl-kicker">FACE READING</p>
        <p className="dl-meta">{today()} · 당신의 관상</p>
        <h2 className="dl-title">{reading.type.title}</h2>
        <p className="dl-summary">{reading.type.summary}</p>
      </header>

      <div className="face-share-main">
        <div className="face-share-photo">
          <FaceCanvas
            image={analysis.image}
            points={analysis.points}
            hairline={analysis.hairline.kind === 'found' ? analysis.hairline.point : null}
            lines={analysis.lines}
          />
        </div>

        <div className="face-share-side">
          <section>
            <h3 className="dl-label">
              <small>FORTUNE</small>운세 지표
            </h3>
            <ul className="dl-bars">
              {reading.scores.map((s) => (
                <li key={s.key} className={s.score === best ? 'is-best' : ''}>
                  <span>{s.label}</span>
                  <span className="dl-bar">
                    <span style={{ width: `${s.score}%` }} />
                  </span>
                  <b>{s.score}</b>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="dl-label">
              <small>SAMJEONG</small>삼정 · {reading.samjeong.title}
            </h3>
            <div className="face-share-samjeong">
              {SAMJEONG_PARTS.map((p) => (
                <div key={p.key} className="dl-box">
                  <h4>
                    {p.name} <small>{p.age}</small>
                  </h4>
                  <p>{Math.round(reading.samjeong.ratios[p.key] * 100)}%</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      <section>
        <h3 className="dl-label">
          <small>FEATURES</small>부위별 풀이
        </h3>
        <div className="face-share-traits">
          {reading.traits.map((t) => (
            <div key={t.key} className="dl-box">
              <span className="dl-part">{t.part}</span>
              <h4>{t.title}</h4>
              <p>{t.measured}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="dl-note">얼굴 특징점 478개의 비율로 정해진 규칙에 따라 풀이했어요 · 엔터테인먼트 목적의 콘텐츠입니다.</p>
    </>
  );
}
