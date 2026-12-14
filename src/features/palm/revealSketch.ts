// 분석이 끝난 뒤 결과 화면 직전에 보여 주는 p5.js 연출 (약 3초)
//   ① 사진을 어둡게 → ② 손 특징점 21개가 차례로 찍히고 뼈대선 연결
//   → ③ 손바닥 너비(길이 비교 기준) 표시 → ④ 생명선 · 두뇌선 · 감정선을 한 줄씩 그리며 이름표
// 사진 틀(4:5)을 꽉 채우도록 사진을 잘라서 그림 (palm-photo의 object-fit: cover와 같음)
import type p5 from 'p5';
import { LINE_INFO, type LineKey } from './config';
import type { Pt } from './lineMetrics';

export type RevealData = {
  image: HTMLCanvasElement;
  points: { x: number; y: number }[]; // 손 특징점 21개 (사진 좌표)
  lines: { key: LineKey; paths: Pt[][] }[];
};

export const REVEAL_SECONDS = 3.4;

const W = 480;
const H = 600;
// 팀 공식 색 (theme.css와 같은 값)
const PAPER: [number, number, number] = [236, 229, 214]; // --color-bg
const INK: [number, number, number] = [27, 24, 21]; // --color-text
const RED: [number, number, number] = [196, 55, 42]; // --color-gold (인주)

// MediaPipe 손 뼈대 연결
const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const prog = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const ease = (v: number) => 1 - (1 - v) ** 3;

export function createRevealSketch(data: RevealData) {
  const { image } = data;
  const s = Math.max(W / image.width, H / image.height);
  const ox = (W - image.width * s) / 2;
  const oy = (H - image.height * s) / 2;
  const tx = (p: { x: number; y: number }) => ({ x: ox + p.x * s, y: oy + p.y * s });
  const pts = data.points.map(tx);
  const lines = data.lines.map((l) => ({ key: l.key, paths: l.paths.map((path) => path.map(tx)) }));

  // 이름표 자리: 이미 놓인 이름표(손바닥 너비 포함)와 겹치지 않게 위·아래로 비켜 놓음 (한 번 정하면 고정)
  const placed: { x: number; y: number }[] = [{ x: (pts[5].x + pts[17].x) / 2, y: Math.min(pts[5].y, pts[17].y) - 22 }];
  const fixed: number[] = [];
  const labelY = (k: number, x: number, y: number) => {
    if (fixed[k] !== undefined) return fixed[k];
    const free = (yy: number) => placed.every((q) => Math.abs(q.x - x) > 110 || Math.abs(q.y - yy) > 38);
    const pick = [y - 24, y + 28, y - 62, y + 66, y - 100].find(free) ?? y - 24;
    placed.push({ x, y: pick });
    fixed[k] = pick;
    return pick;
  };

  return (p: p5) => {
    p.setup = () => {
      p.pixelDensity(Math.min(2, window.devicePixelRatio || 1));
      p.createCanvas(W, H);
      p.textFont('Pretendard, sans-serif');
    };

    p.draw = () => {
      const t = p.millis() / 1000;
      const ctx = p.drawingContext as CanvasRenderingContext2D;
      ctx.drawImage(image, ox, oy, image.width * s, image.height * s);
      // ① 사진을 먹색으로 살짝 덮어 선이 잘 보이게
      p.noStroke();
      p.fill(INK[0], INK[1], INK[2], 120 * prog(t, 0, 0.4));
      p.rect(0, 0, W, H);

      // ② 뼈대선 → 특징점 (손목부터 손끝 쪽으로 차례로)
      const bone = prog(t, 0.2, 1.1);
      p.stroke(PAPER[0], PAPER[1], PAPER[2], 150);
      p.strokeWeight(1.4);
      BONES.forEach(([a, b], i) => {
        const g = ease(clamp01(bone * BONES.length - i));
        if (g <= 0) return;
        p.line(pts[a].x, pts[a].y, pts[a].x + (pts[b].x - pts[a].x) * g, pts[a].y + (pts[b].y - pts[a].y) * g);
      });
      pts.forEach((q, i) => {
        const g = ease(prog(t, 0.15 + i * 0.04, 0.35 + i * 0.04));
        if (g <= 0) return;
        p.noStroke();
        p.fill(RED[0], RED[1], RED[2], 255 * g);
        p.circle(q.x, q.y, 3 + 5 * g);
      });

      // ③ 손바닥 너비 (검지 뿌리 5 ~ 새끼 뿌리 17): 모든 손금 길이를 이 길이로 나눠 비교
      const w = ease(prog(t, 1.0, 1.4));
      if (w > 0) {
        const a = pts[5];
        const b = pts[17];
        ctx.save();
        ctx.setLineDash([6, 6]);
        p.stroke(PAPER[0], PAPER[1], PAPER[2], 230);
        p.strokeWeight(2);
        p.line(a.x, a.y, a.x + (b.x - a.x) * w, a.y + (b.y - a.y) * w);
        ctx.restore();
        tag(p, '손바닥 너비 (기준)', (a.x + b.x) / 2, Math.min(a.y, b.y) - 22, w * (1 - prog(t, 2.9, 3.3)), PAPER, INK);
      }

      // ④ 세 줄을 한 줄씩 (생명선 → 두뇌선 → 감정선)
      lines.forEach((line, k) => {
        const start = 1.4 + k * 0.5;
        const g = prog(t, start, start + 0.6);
        if (g <= 0) return;
        const rgb = LINE_INFO[line.key].rgb;
        const total = line.paths.reduce((n, path) => n + path.length, 0);
        let budget = Math.floor(total * g);
        for (const path of line.paths) {
          if (budget <= 1) break;
          const count = Math.min(path.length, budget);
          budget -= count;
          for (const [weight, c, alpha] of [
            [9, PAPER, 210],
            [4.5, rgb, 255],
          ] as const) {
            p.noFill();
            p.stroke(c[0], c[1], c[2], alpha);
            p.strokeWeight(weight);
            p.beginShape();
            for (let i = 0; i < count; i++) p.vertex(path[i].x, path[i].y);
            p.endShape();
          }
        }
        // 이름표: 가장 긴 조각의 가운데 위
        const longest = line.paths.reduce((x, y) => (y.length > x.length ? y : x), [] as Pt[]);
        if (longest.length && g > 0.5) {
          const mid = longest[Math.floor(longest.length / 2)];
          tag(p, LINE_INFO[line.key].name, mid.x, labelY(k, mid.x, mid.y), ease(prog(g, 0.5, 1)), PAPER, rgb);
        }
      });
    };
  };
}

/** 사진 위 작은 이름표 (캔버스 480px → 화면 320px로 줄어드니 글씨는 크게) */
function tag(p: p5, text: string, x: number, y: number, a: number, bg: readonly number[], fg: readonly number[]) {
  if (a <= 0) return;
  p.textSize(20);
  p.textStyle(p.BOLD);
  const w = p.textWidth(text) + 20;
  const left = Math.min(Math.max(x - w / 2, 6), W - w - 6);
  const top = Math.min(Math.max(y - 17, 6), H - 40);
  p.noStroke();
  p.fill(bg[0], bg[1], bg[2], 235 * a);
  p.rect(left, top, w, 34, 2);
  p.fill(fg[0], fg[1], fg[2], 255 * a);
  p.textAlign(p.LEFT, p.CENTER);
  p.text(text, left + 10, top + 18);
}
