// 손 특징점 21개로 '손 윤곽선' 점들을 만듭니다. (카메라 화면에서 손을 따라 그리는 점선용)
// 손목(엄지 쪽) → 엄지 → 검지 → 중지 → 약지 → 새끼 → 손바닥 바깥 → 손목(새끼 쪽) 순서의 열린 선이에요.
// 손가락 굵기는 손바닥 너비(검지 뿌리 5번 ~ 새끼 뿌리 17번 거리)에 비례해서 정합니다.
import type { Point } from './handDetector';

// 손가락 굵기 (손바닥 너비 대비)
const THUMB_W = 0.3;
const FINGERS: { ids: [number, number, number, number]; w: number }[] = [
  { ids: [5, 6, 7, 8], w: 0.26 },     // 검지
  { ids: [9, 10, 11, 12], w: 0.27 },  // 중지
  { ids: [13, 14, 15, 16], w: 0.25 }, // 약지
  { ids: [17, 18, 19, 20], w: 0.22 }, // 새끼
];
const WEB_AT = 0.35; // 손가락 사이 갈라지는 곳 = 뿌리 → 둘째 마디 사이 35% 지점

const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const unit = (a: Point): Point => {
  const l = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / l, y: a.y / l };
};
/** 방향 d에 수직이면서 ref 쪽을 향하는 단위 벡터 */
const normalToward = (d: Point, ref: Point): Point => {
  const n = { x: -d.y, y: d.x };
  return dot(n, ref) >= 0 ? n : mul(n, -1);
};

/**
 * 손가락 하나의 윤곽: 첫 번째 면(upRef 쪽)을 따라 올라가 → 손끝을 돌아 → 반대 면으로 내려옴
 * joints: 아래(뿌리)에서 손끝 순서
 */
function fingerOutline(joints: Point[], halfW: number, upRef: Point): Point[] {
  const upSide: Point[] = [];
  const downSide: Point[] = [];
  joints.forEach((j, i) => {
    const a = joints[Math.max(0, i - 1)];
    const b = joints[Math.min(joints.length - 1, i + 1)];
    const n = normalToward(unit(sub(b, a)), upRef);
    const w = halfW * (1 - (0.15 * i) / (joints.length - 1)); // 손끝으로 갈수록 살짝 가늘게
    upSide.push(add(j, mul(n, w)));
    downSide.push(sub(j, mul(n, w)));
  });

  // 손끝 둥글게
  const tip = joints[joints.length - 1];
  const d = unit(sub(tip, joints[joints.length - 2]));
  const n = normalToward(d, upRef);
  const w = halfW * 0.85;
  const cap = [
    add(add(tip, mul(d, w * 0.55)), mul(n, w * 0.75)),
    add(tip, mul(d, w * 1.0)),
    sub(add(tip, mul(d, w * 0.55)), mul(n, w * 0.75)),
  ];
  return [...upSide, ...cap, ...downSide.reverse()];
}

/** 특징점 21개(화면 좌표) → 손 윤곽선 점들. 손이 너무 작으면 빈 배열 */
export function handOutline(p: Point[]): Point[] {
  const palmW = Math.hypot(p[5].x - p[17].x, p[5].y - p[17].y);
  if (palmW < 8) return [];
  const across = unit(sub(p[5], p[17])); // 새끼 → 검지 쪽 (엄지 쪽)
  const up = unit(sub(p[9], p[0]));      // 손목 → 손가락 쪽

  const out: Point[] = [];

  // 손목 엄지 쪽에서 시작
  out.push(add(p[0], mul(across, palmW * 0.32)));

  // 엄지: 바깥 면(손목 쪽)으로 올라가 손끝을 돌고, 안쪽 면(검지 쪽)으로 내려옴. 안쪽 면 맨 아래(손바닥 속)는 뺌
  const thumb = fingerOutline([p[1], p[2], p[3], p[4]], (palmW * THUMB_W) / 2, sub(across, up));
  out.push(...thumb.slice(0, -1));

  // 엄지와 검지 사이 물갈퀴
  out.push(lerp(p[2], p[5], 0.5));

  // 네 손가락 (사이사이 갈라지는 곳은 이웃 손가락 두 점의 가운데)
  FINGERS.forEach(({ ids, w }, i) => {
    const joints = [lerp(p[ids[0]], p[ids[1]], WEB_AT), p[ids[1]], p[ids[2]], p[ids[3]]];
    const f = fingerOutline(joints, (palmW * w) / 2, across);
    if (i > 0) {
      const last = out[out.length - 1];
      out.push(lerp(last, f[0], 0.5)); // 손가락 사이 골짜기
    }
    out.push(...f);
  });

  // 손바닥 새끼 쪽 바깥 → 손목
  out.push(sub(p[17], mul(across, palmW * 0.12)));
  out.push(sub(lerp(p[17], p[0], 0.5), mul(across, palmW * 0.2)));
  out.push(sub(p[0], mul(across, palmW * 0.36)));
  return out;
}

/** 점들을 부드러운 곡선으로 잇기 (점과 점 사이 가운데를 지나는 2차 곡선) */
export function traceSmooth(ctx: CanvasRenderingContext2D, pts: Point[]) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mid = lerp(pts[i], pts[i + 1], 0.5);
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mid.x, mid.y);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}
