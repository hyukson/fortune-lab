import { useEffect, useMemo, useState } from 'react';
import { isLandmarkerReady, loadLandmarker } from '../core/landmarker';
import type { Analysis, MetricKey } from '../types';
import FaceCanvas from './FaceCanvas';
import Photo from './Photo';
import { PART_ORDER, SCAN_CONTOUR, SCAN_FIND, SCAN_SAMJEONG, SCAN_SUMMARY, partWindow } from './scanTimeline';

// 분석 중 화면
//  - analysis가 아직 없으면: 사진 위로 빛이 훑는 대기 연출
//  - analysis가 오면: 실제 검출된 특징점으로 스캔 연출을 재생한 뒤 onDone
//    사진 옆에는 단계별 체크리스트 — 지금 재는 항목이 표시되고, 끝난 항목엔 잰 값이 붙음
type Props = {
  image: HTMLCanvasElement | null;
  analysis: Extract<Analysis, { ok: true }> | null;
  onDone: () => void;
};

/** 받침이 있으면 "을", 없으면 "를" (예: 얼굴형을, 코를) */
const eulReul = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '을' : '를';
};

/** "눈꼬리 각도 = 8.7°" → "8.7°" */
const valueOf = (measured: string) => measured.split('=').pop()?.trim() ?? '';

type Step = { label: string; doing: string; value: string; start: number };

export default function ScanStep({ image, analysis, onDone }: Props) {
  // 처음 들어온 사람은 AI 모델을 내려받는 몇 초 동안 기다려야 해서, 그동안은 따로 안내
  const [modelReady, setModelReady] = useState(isLandmarkerReady);
  useEffect(() => {
    if (modelReady) return;
    let alive = true;
    loadLandmarker()
      .then(() => alive && setModelReady(true))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [modelReady]);

  // 연출이 시작된 뒤 지난 시간(초) — 체크리스트 진행에 사용
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!analysis) return;
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed((performance.now() - start) / 1000), 100);
    return () => window.clearInterval(timer);
  }, [analysis]);

  // 사진 위에 띄울 부위별 측정값, 체크리스트 (분석 결과가 바뀔 때만 새로 만듦)
  const { partLabels, steps } = useMemo(() => {
    if (!analysis) return { partLabels: undefined, steps: [] as Step[] };
    const { reading } = analysis;
    const traits = new Map(reading.traits.map((t) => [t.key, t]));
    const labels: Partial<Record<MetricKey, string>> = {};
    for (const key of PART_ORDER) {
      const tr = traits.get(key);
      if (tr) labels[key] = `${tr.part} ${valueOf(tr.measured)}`;
    }
    const r = reading.samjeong.ratios;
    const list: Step[] = [
      { label: '얼굴 찾기', doing: '얼굴과 특징점을 찾고 있어요', value: '특징점 478개', start: SCAN_FIND.start },
      { label: '윤곽 읽기', doing: '얼굴 윤곽을 읽고 있어요', value: '눈 · 코 · 입 · 턱', start: SCAN_CONTOUR.start + 0.2 },
      {
        label: '삼정 재기',
        doing: '삼정의 길이를 재고 있어요',
        value: `${Math.round(r.upper * 100)} : ${Math.round(r.middle * 100)} : ${Math.round(r.lower * 100)}`,
        start: SCAN_SAMJEONG.start,
      },
      ...PART_ORDER.map((key, i) => {
        const tr = traits.get(key);
        return { label: tr?.part ?? key, doing: `${tr?.part ?? key}${eulReul(tr?.part ?? key)} 재고 있어요`, value: tr ? valueOf(tr.measured) : '', start: partWindow(i).start };
      }),
      { label: '풀이 정리', doing: '측정값을 풀이로 옮기고 있어요', value: reading.type.title, start: SCAN_SUMMARY },
    ];
    return { partLabels: labels, steps: list };
  }, [analysis]);

  const active = steps.reduce((acc, s, i) => (elapsed >= s.start ? i : acc), 0);
  const current = steps[active];

  return (
    <section className="face-step face-scan">
      <div className="face-frame">
        {analysis ? (
          <FaceCanvas
            image={analysis.image}
            points={analysis.points}
            hairline={analysis.hairline.kind === 'found' ? analysis.hairline.point : null}
            lines={analysis.lines}
            animate
            onDone={onDone}
            partLabels={partLabels}
            samjeong={analysis.reading.samjeong.ratios}
          />
        ) : (
          <>
            {image && <Photo image={image} />}
            <div className="face-sweep" />
          </>
        )}
      </div>

      <div className="face-scan-side">
        <p className="face-hint" role="status" aria-live="polite">
          {analysis
            ? current.doing
            : modelReady
              ? '얼굴을 찾고 있어요'
              : 'AI 모델을 불러오고 있어요'}
        </p>
        {!analysis && !modelReady && (
          <p className="face-fineprint">처음 한 번만 모델을 내려받느라 몇 초 걸려요. 사진은 이 기기 밖으로 나가지 않아요.</p>
        )}

        {/* 단계별 체크리스트: 끝난 항목 ✓ + 잰 값, 지금 항목은 깜빡이는 점 */}
        {analysis && (
          <ol className="face-scan-steps">
            {steps.map((s, i) => {
              const state = i < active || (i === active && i === steps.length - 1 && elapsed >= s.start + 0.6) ? 'is-done' : i === active ? 'is-active' : '';
              return (
                <li key={s.label} className={state}>
                  <span className="face-scan-mark" aria-hidden="true" />
                  <span className="face-scan-label">{s.label}</span>
                  <span className="face-scan-value">{state === 'is-done' ? s.value : ''}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
