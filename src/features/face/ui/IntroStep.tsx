import { useEffect, useRef, useState } from 'react';
import { loadLandmarker } from '../core/landmarker';
import { FACE_ART, FACE_LEVELS, FACE_SPOTS } from '../content/faceArt';
import type { Sex } from '../types';

// 첫 화면: 왼쪽 안내 + 성별(선택) + 촬영/업로드 버튼, 오른쪽 사진 틀(끌어다 놓기)
type Props = {
  onFile: (file: File) => void;
  onCamera: () => void;
  sex: Sex;
  onSex: (sex: Sex) => void;
  notice?: string; // 카메라를 못 쓸 때 등 안내
};

const TIPS = ['정면을 보고', '편안한 무표정', '밝은 곳에서', '한 사람만'];
const SEXES: { value: Sex; label: string }[] = [
  { value: 'any', label: '선택 안 함' },
  { value: 'female', label: '여성' },
  { value: 'male', label: '남성' },
];

export default function IntroStep({ onFile, onCamera, sex, onSex, notice }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  // 사용자가 안내를 읽는 동안 모델과 p5를 미리 불러와 대기 시간을 줄임
  useEffect(() => {
    loadLandmarker().catch(() => {});
    import('p5').catch(() => {});
  }, []);

  return (
    <section className="face-step face-intro">
      <div className="face-intro-text">
        <p className="face-kicker">二 · 관상</p>
        <h2 className="face-headline">얼굴에 담긴 이야기를 읽어드려요</h2>
        <p className="face-lead">
          얼굴의 길이와 너비, 눈과 코와 입의 자리를 478개의 특징점으로 재어 전통 관상 풀이로 이어 드립니다.
        </p>

        <ul className="face-tips">
          {TIPS.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>

        <fieldset className="face-sex">
          <legend>성별 (선택)</legend>
          <div className="face-segment">
            {SEXES.map((s) => (
              <label key={s.value} className={sex === s.value ? 'is-on' : ''}>
                <input type="radio" name="face-sex" value={s.value} checked={sex === s.value} onChange={() => onSex(s.value)} />
                {s.label}
              </label>
            ))}
          </div>
          <p className="face-fineprint">얼굴 비율의 평균이 성별마다 달라서, 고르면 같은 성별 기준으로 비교해요.</p>
        </fieldset>

        {notice && <p className="face-notice" role="status">{notice}</p>}

        <div className="face-actions">
          <button className="btn" onClick={onCamera}>카메라로 촬영하기</button>
          <button className="face-btn-ghost" onClick={() => inputRef.current?.click()}>사진 올리기</button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            e.target.value = ''; // 같은 파일을 다시 고를 수 있게
          }}
        />
        <p className="face-fineprint">사진은 서버로 전송되지 않고 내 기기 안에서만 분석돼요.</p>
      </div>

      <div className="face-frame-wrap">
      <div
        className={`face-frame face-drop${dragging ? ' is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) onFile(file);
        }}
      >
        <FaceGuide />
        <p className="face-drop-hint">사진을 여기에 끌어다 놓아도 돼요</p>
      </div>
      <span className="face-vertical" aria-hidden="true">얼굴을 선 안에 맞춰 주세요</span>
      </div>
    </section>
  );
}

// 얼굴 가이드 그림: 옛 관상책의 "관상도"처럼
//  - 사진 여러 장의 얼굴 특징점을 평균 낸 "평균 얼굴"을 매끈한 먹선으로 (content/faceArt.ts)
//  - 삼정(상정·중정·하정) 구분선과 오른쪽 이름표
//  - 관상에서 보는 주요 자리(인당·산근·관골·준두·인중·지각)에 붉은 점과 이름
//  - 처음 보일 때 선이 붓으로 그리듯 차례로 그려짐 (face.css의 .face-guide-*)
const { indang, sangeun, gwangolL, gwangolR, jundu, injung, jigak } = FACE_SPOTS;
const POINTS: { x: number; y: number; name?: string }[] = [
  { ...indang, name: '인당' },
  sangeun,
  { ...gwangolL, name: '관골' },
  gwangolR,
  { ...jundu, name: '준두' },
  injung,
  { ...jigak, name: '지각' },
];
const { hairline, brow, noseBase, chin } = FACE_LEVELS;
const ZONES = [
  { name: '상정', from: hairline, to: brow },
  { name: '중정', from: brow, to: noseBase },
  { name: '하정', from: noseBase, to: chin },
];

function FaceGuide() {
  return (
    <svg className="face-guide-art" viewBox="0 0 270 310" aria-hidden="true">
      {/* 삼정 구분선 + 오른쪽 괄호와 이름표 */}
      <g className="face-guide-grid">
        <path d={[hairline, brow, noseBase, chin].map((y) => `M14 ${y}H236`).join('')} />
        <path className="face-guide-bracket" d={ZONES.map((z) => `M240 ${z.from + 2}V${z.to - 2}`).join('')} />
      </g>
      <g className="face-guide-zones">
        {ZONES.map((z) => (
          <text key={z.name} x="257" y={(z.from + z.to) / 2 - 13}>
            {z.name}
          </text>
        ))}
      </g>

      {/* 평균 얼굴: 윤곽 · 귀 · 목 → 눈썹 · 눈 → 코 → 입 순서로 그려짐 */}
      <path className="face-guide-soft" pathLength={1} d={FACE_ART.ears + FACE_ART.neck} />
      <path className="face-guide-contour" pathLength={1} d={FACE_ART.head} />
      <path className="face-guide-brow" d={FACE_ART.brows} />
      <path className="face-guide-feature" pathLength={1} d={FACE_ART.lidsUpper} />
      <path className="face-guide-feature lower" pathLength={1} d={FACE_ART.lidsLower} />
      <g className="face-guide-iris">
        {FACE_ART.irises.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r={c.r} />
            <circle className="face-guide-glint" cx={c.x + c.r * 0.35} cy={c.y - c.r * 0.35} r={c.r * 0.28} />
          </g>
        ))}
      </g>
      <path className="face-guide-feature f2 lower" pathLength={1} d={FACE_ART.bridge} />
      <path className="face-guide-feature f2" pathLength={1} d={FACE_ART.nose} />
      <path className="face-guide-lips" d={FACE_ART.lips} />
      <path className="face-guide-feature f3" pathLength={1} d={FACE_ART.lipLine} />
      <path className="face-guide-feature f3 lower" pathLength={1} d={FACE_ART.lipTop} />

      {/* 주요 자리: 붉은 점 + 왼쪽 이름 */}
      <g className="face-guide-points">
        {POINTS.map((pt, i) => (
          <g key={i} style={{ animationDelay: `${1.7 + i * 0.12}s` }}>
            <circle cx={pt.x} cy={pt.y} r="2.8" />
            {pt.name && (
              <>
                <path className="face-guide-leader" d={`M${pt.x - 5} ${pt.y}H28`} />
                <text x={26} y={pt.y + 4} textAnchor="end">
                  {pt.name}
                </text>
              </>
            )}
          </g>
        ))}
      </g>
    </svg>
  );
}
