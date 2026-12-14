import { useEffect, useState } from 'react';
import { CONSTELLATIONS } from './constellations';
import { formatDate, type Fortune } from './fortune';

// "운세 보기"를 누른 뒤 결과가 나오기 전 짧은 연출 (약 2.6초)
//  - 어두운 하늘에 내 별자리의 별이 하나씩 떠오르고, 별끼리 선이 이어짐
//  - 옆 체크리스트: 별자리 찾기 → 오늘의 별 배치 → 12별자리 순위 → 분야별 운세 (끝나면 값이 붙음)
// 실제 계산은 이미 끝나 있고(바로 계산됨), 무엇을 따져 보는지 보여 주기 위한 연출입니다.

export const READING_MS = 2600;

const STEP_TIMES = [0, 0.6, 1.2, 1.8]; // 단계 시작(초)

export default function ZodiacReading({ fortune, onDone }: { fortune: Fortune; onDone: () => void }) {
  const [elapsed, setElapsed] = useState(0);
  const sky = CONSTELLATIONS[fortune.sign.id];

  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed((performance.now() - start) / 1000), 100);
    const done = window.setTimeout(onDone, READING_MS);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(done);
    };
  }, [onDone]);

  const steps = [
    { label: '생년월일로 별자리 찾기', value: `${fortune.sign.symbol} ${fortune.sign.name}` },
    { label: '오늘의 별 배치 읽기', value: formatDate(fortune.date) },
    { label: '12별자리 순위 매기기', value: `${fortune.rank}위` },
    { label: '분야별 운세 풀기', value: '애정 · 금전 · 학업 · 건강' },
  ];
  const active = STEP_TIMES.reduce((acc, s, i) => (elapsed >= s ? i : acc), 0);

  // 별자리 좌표(0~1)를 그림 영역(가로 300 × 세로 200, 여백 30)으로
  const X = (v: number) => 30 + v * 240;
  const Y = (v: number) => 20 + v * 160;

  return (
    <section className="zodiac-reading" aria-live="polite">
      <div className="zodiac-reading-sky">
        <svg viewBox="0 0 300 200" aria-hidden="true">
          {/* 배경의 작은 별들 */}
          {Array.from({ length: 40 }, (_, i) => (
            <circle
              key={`bg${i}`}
              className="zodiac-reading-dust"
              cx={(i * 73) % 300}
              cy={(i * 37) % 200}
              r={i % 5 === 0 ? 0.9 : 0.5}
              style={{ animationDelay: `${(i % 7) * 0.2}s` }}
            />
          ))}
          {/* 별자리 선: 별이 뜬 뒤 차례로 이어짐 */}
          {sky?.lines.map(([a, b], i) => (
            <line
              key={`l${i}`}
              className="zodiac-reading-line"
              pathLength={1}
              x1={X(sky.stars[a][0])}
              y1={Y(sky.stars[a][1])}
              x2={X(sky.stars[b][0])}
              y2={Y(sky.stars[b][1])}
              style={{ animationDelay: `${0.7 + i * 0.15}s` }}
            />
          ))}
          {/* 별: 밝기에 따라 크기가 다르고 하나씩 떠오름 */}
          {sky?.stars.map(([x, y, mag], i) => (
            <circle
              key={`s${i}`}
              className="zodiac-reading-star"
              cx={X(x)}
              cy={Y(y)}
              r={1.4 + mag * 1.1}
              style={{ animationDelay: `${0.1 + i * 0.08}s` }}
            />
          ))}
        </svg>
      </div>

      <div className="zodiac-reading-side">
        <p className="zodiac-reading-title">별의 기운을 읽고 있어요</p>
        <ol className="zodiac-reading-steps">
          {steps.map((s, i) => {
            const state = i < active ? 'is-done' : i === active ? 'is-active' : '';
            return (
              <li key={s.label} className={state}>
                <span className="zodiac-reading-mark" aria-hidden="true" />
                <span>{s.label}</span>
                <b>{state === 'is-done' ? s.value : ''}</b>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
