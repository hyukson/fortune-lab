import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import NextSteps from '../../../components/NextSteps';
import DownloadButton from '../../download/DownloadButton';
import ShareButton from '../../download/ShareButton';
import type { Analysis, Reading } from '../types';
import DevPanel from './DevPanel';
import FaceShareCard from './FaceShareCard';
import FaceCanvas from './FaceCanvas';

// 결과 화면 (관상 감정서): 대표 유형 + 도장 → 얼굴 측정 그림 | 운세 지표 · 삼정 → 부위별 풀이 → 계산 근거
type Props = { analysis: Extract<Analysis, { ok: true }>; onRetry: () => void };

export default function ResultStep({ analysis, onRetry }: Props) {
  const { reading } = analysis;
  const [showIndices, setShowIndices] = useState(false);

  return (
    <section className="face-step face-result">
      {/* id는 결과 저장(장진영 님 DownloadButton)이 저장할 영역을 찾는 데 사용 */}
      <div id="face-result" className="face-result-body">
        <header className="face-type">
          <p className="face-eyebrow">관상 감정서 · 제 {serial()} 호</p>
          <h2 className="face-type-title">{reading.type.title}</h2>
          <p className="face-lead">{reading.type.summary}</p>
          <div className="face-stamp" aria-hidden="true">
            運勢
            <br />
            硏究所
            <br />印
          </div>
        </header>

        <div className="face-result-main">
          <div className="face-frame">
            <FaceCanvas
              image={analysis.image}
              points={analysis.points}
              hairline={analysis.hairline.kind === 'found' ? analysis.hairline.point : null}
              lines={analysis.lines}
              showIndices={showIndices}
            />
          </div>

          <div className="face-result-side">
            <section>
              <h3 className="face-card-title">
                운세 지표 <em>다섯 가지</em>
              </h3>
              <ScoreBars scores={reading.scores} />
            </section>

            <section>
              <h3 className="face-card-title">
                삼정 <em>{reading.samjeong.title}</em>
              </h3>
              <Samjeong samjeong={reading.samjeong} />
            </section>
          </div>
        </div>

        <section className="face-traits">
          <h3 className="face-card-title">
            부위별 풀이 <em>여섯 곳</em>
          </h3>
          {reading.traits.map((trait) => (
            <article key={trait.key} className="face-trait">
              <p className="face-trait-part">{trait.part}</p>
              <div>
                <h4 className="face-trait-title">{trait.title}</h4>
                <p className="face-trait-text">{trait.text}</p>
              </div>
              <div className="face-gauge" role="img" aria-label={`${trait.part}: ${trait.measured}`}>
                <div className="face-gauge-track">
                  <span className="face-gauge-mark" style={{ left: `${trait.position}%` }} />
                </div>
                <div className="face-gauge-scale">
                  {trait.scale.map((name) => (
                    <span key={name}>{name}</span>
                  ))}
                </div>
                <p className="face-trait-measured">{trait.measured}</p>
              </div>
            </article>
          ))}
        </section>
      </div>

      <details className="face-card face-method">
        <summary>어떻게 계산했나요?</summary>
        <ol>
          <li>MediaPipe Face Landmarker로 얼굴에서 478개의 특징점을 찾습니다.</li>
          <li>정면·무표정·밝기 등 사진 조건을 검사해 통과한 사진만 분석합니다.</li>
          <li>두 눈을 수평으로 맞춘 뒤 얼굴형·눈·코·입·턱의 비율과 삼정 길이를 잽니다.</li>
          <li>측정값을 미리 정해 둔 기준 범위와 비교해 풀이 문구와 지표 점수를 정합니다.</li>
        </ol>
        <p>
          같은 사진이면 언제나 같은 결과가 나옵니다. 풀이는 전통 관상 해석을 바탕으로 한 오락용 콘텐츠이며,
          실제 성격이나 미래를 예측하지 않습니다. (규칙 {reading.ruleVersion})
        </p>
      </details>

      <div className="face-actions">
        <DownloadButton targetId="face-result" card={<FaceShareCard analysis={analysis} />} />
        <ShareButton text={`내 관상은 「${reading.type.title}」`} path="/face" className="face-btn-ghost" />
        <button className="face-btn-ghost" onClick={onRetry}>다시 하기</button>
        {/* 메인 화면이 맨 위부터 보이도록 스크롤을 올린 뒤 이동 (손금·별자리와 같은 버튼, 장진영 추가) */}
        <Link to="/" className="face-btn-ghost face-btn-link" onClick={() => window.scrollTo(0, 0)}>
          메인으로 가기
        </Link>
      </div>

      <NextSteps current="face" />

      <DevPanel data={{ ...analysis.metrics, ...analysis.quality }}>
        <label className="face-dev-toggle">
          <input type="checkbox" checked={showIndices} onChange={(e) => setShowIndices(e.target.checked)} />
          점 번호 보기
        </label>
      </DevPanel>
    </section>
  );
}

// 감정서 번호: 오늘 날짜의 월·일 (예: 12월 7일 → 1207)
function serial() {
  const d = new Date();
  return `${d.getMonth() + 1}${String(d.getDate()).padStart(2, '0')}`;
}

// 운세 지표: 가는 선 막대, 가장 높은 지표만 붉은색
function ScoreBars({ scores }: { scores: Reading['scores'] }) {
  const best = Math.max(...scores.map((s) => s.score));
  return (
    <ul className="face-scores">
      {scores.map((s) => (
        <li key={s.key} className={s.score === best ? 'is-best' : ''}>
          <span>{s.label}</span>
          <i style={{ '--v': `${s.score}%` } as CSSProperties} />
          <b>{s.score}</b>
        </li>
      ))}
    </ul>
  );
}

// 상정(이마)을 어떻게 쟀는지 알려주는 문구
const SAMJEONG_NOTE: Record<Reading['samjeong']['hairline'], string> = {
  found: '측정 근거 · 머리카락이 시작되는 곳부터 미간, 코 밑, 턱 끝까지의 세로 길이 비율',
  covered: '앞머리가 이마를 덮고 있어 상정은 보이는 이마 위쪽까지로 재고, 같은 방식으로 잰 평균과 비교했어요.',
  notFound: '머리카락 경계가 보이지 않아 상정은 보이는 이마 위쪽까지로 재고, 같은 방식으로 잰 평균과 비교했어요.',
  unavailable: '머리카락 분석을 불러오지 못해 상정은 보이는 이마 위쪽까지로 재고, 같은 방식으로 잰 평균과 비교했어요.',
};

const PARTS = [
  { key: 'upper', name: '상정', era: '초년' },
  { key: 'middle', name: '중정', era: '중년' },
  { key: 'lower', name: '하정', era: '말년' },
] as const;

function Samjeong({ samjeong }: { samjeong: Reading['samjeong'] }) {
  return (
    <>
      <div className="face-samjeong">
        {PARTS.map((part) => (
          <div
            key={part.key}
            className={`face-samjeong-part${samjeong.key === part.key ? ' is-top' : ''}`}
          >
            <span>{part.name}</span>
            <strong>{Math.round(samjeong.ratios[part.key] * 100)}%</strong>
            <small>{part.era}</small>
          </div>
        ))}
      </div>
      <p className="face-trait-text">{samjeong.text}</p>
      <p className="face-trait-measured">{SAMJEONG_NOTE[samjeong.hairline]}</p>
    </>
  );
}
