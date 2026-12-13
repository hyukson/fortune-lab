// 밤하늘 천체 원판 느낌을 p5로 그리는 함수들
//   성운 배경, 반짝이는 별, 행성, 달의 위상, 초승달, 돌아가는 원판
// 참고 이미지는 분위기만 보고, 그림은 전부 코드로 새로 그렸음 (이미지 파일 안 씀)

import type p5 from 'p5';
import { MOON, MOON_GLOW, PALETTE, STAR, STAR_LIGHT, mix, type RGB } from './palette';

const TAU = Math.PI * 2;

/**
 * 보라색 성운 배경 만들기 (처음에 한 번만 만들어 두고 계속 씀)
 * 240×150 작은 이미지에 픽셀마다 펄린 노이즈 값을 넣어서 구름 진하기로 썼다.
 * 진한 곳일수록 배경색 → 카드 보라 → 연보라 순으로 섞이게 함 (팀 색만 사용).
 * 가운데는 카드랑 글자가 잘 보여야 해서 옅게, 가장자리는 진하게.
 * 작게 만들고 화면 크기로 늘리면 저절로 뿌옇게 번져서 구름처럼 보임.
 */
export function createNebula(p: p5): p5.Image {
  const W = 240;
  const H = 150;
  const img = p.createImage(W, H);
  p.noiseSeed(Math.floor(p.random(100000)));
  p.noiseDetail(5, 0.5);
  img.loadPixels();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = p.noise(x * 0.012, y * 0.019); // 큰 구름 덩어리
      const wisp = p.noise(x * 0.04 + 50, y * 0.04 + 50); // 잔결
      // 가운데서 멀어질수록 1에 가까워짐 → 가장자리를 진하게 만들 때 씀
      const dx = (x / W - 0.5) * 2;
      const dy = (y / H - 0.5) * 2;
      const edge = Math.min(1, Math.sqrt(dx * dx + dy * dy) / 1.2);
      let v = Math.min(1, Math.max(0, (n - 0.4) * 2.6)) * (0.55 + 0.45 * wisp);
      v *= 0.3 + 0.7 * edge;

      let c = mix(PALETTE.bg, PALETTE.card, Math.min(1, v * 1.4));
      c = mix(c, PALETTE.sub, Math.max(0, v - 0.45) * 0.6);
      const i = (y * W + x) * 4;
      img.pixels[i] = c[0];
      img.pixels[i + 1] = c[1];
      img.pixels[i + 2] = c[2];
      img.pixels[i + 3] = 255;
    }
  }
  img.updatePixels();
  p.noiseDetail(4, 0.5); // 다른 곳에 영향 안 가게 기본값으로 돌려놓기
  return img;
}

/**
 * 반짝이는 별 ✦
 * 옅은 원 두 개로 빛 번짐을 깔고, 가늘고 긴 마름모 두 개를 십자로 겹친 다음 가운데 흰 점
 */
export function drawSparkle(p: p5, x: number, y: number, s: number, alpha = 255): void {
  // 별빛 노랑: 바깥 번짐은 금빛(STAR), 빛줄기는 연한 금빛(STAR_LIGHT), 가운데 점은 흰빛
  p.noStroke();
  p.fill(...STAR, alpha * 0.14);
  p.circle(x, y, s * 2.4);
  p.fill(...STAR, alpha * 0.28);
  p.circle(x, y, s * 1.1);
  p.fill(...STAR_LIGHT, alpha);
  p.quad(x - s * 1.6, y, x, y - s * 0.12, x + s * 1.6, y, x, y + s * 0.12); // 가로 빛줄기
  p.quad(x, y - s * 1.6, x + s * 0.12, y, x, y + s * 1.6, x - s * 0.12, y); // 세로 빛줄기
  p.fill(...PALETTE.text, alpha);
  p.circle(x, y, s * 0.35);
}

/**
 * 행성 구슬
 * 어두운 원 위에 점점 밝고 작은 원을 왼쪽 위로 조금씩 밀면서 겹치면
 * 빛을 받은 것처럼 입체감이 생김
 */
export function drawPlanet(p: p5, x: number, y: number, r: number, base: RGB): void {
  const dark = mix(base, PALETTE.bg, 0.65);
  const light = mix(base, PALETTE.text, 0.6);
  p.noStroke();
  p.fill(...base, 40);
  p.circle(x, y, r * 2.8); // 주변 은은한 빛
  const steps = 5;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const c = t < 0.6 ? mix(dark, base, t / 0.6) : mix(base, light, (t - 0.6) / 0.4);
    p.fill(...c);
    const off = r * 0.3 * t;
    p.circle(x - off, y - off, r * 2 * (1 - t * 0.7));
  }
}

/**
 * 달 모양 (phase 0=삭, 2=상현, 4=보름, 6=하현, 사이 값은 초승·볼록·그믐달)
 * 먼저 밝은 반원을 그리고, 가운데에 폭이 변하는 타원을
 * 밝은색이나 어두운색으로 덮어서 달 모양을 만든다.
 * 원판 고리에 8칸으로 넣었음 (별자리 페이지랑 안 겹치게 별자리 기호 대신 달을 씀)
 */
export function drawMoonPhase(p: p5, x: number, y: number, r: number, phase: number): void {
  const f = (phase % 8) / 8;
  p.push();
  p.translate(x, y);
  p.noStroke();
  p.fill(...PALETTE.card);
  p.circle(0, 0, r * 2);
  if (phase % 8 === 4) {
    p.fill(...PALETTE.gold);
    p.circle(0, 0, r * 2);
  } else if (phase % 8 !== 0) {
    const waxing = f < 0.5; // 차오르는 달은 오른쪽이 밝음
    p.fill(...PALETTE.gold);
    p.arc(0, 0, r * 2, r * 2, waxing ? -p.HALF_PI : p.HALF_PI, waxing ? p.HALF_PI : p.HALF_PI * 3, p.PIE);
    const gibbous = f > 0.25 && f < 0.75; // 반달보다 더 찬 달이면 타원도 밝은색
    p.fill(...(gibbous ? PALETTE.gold : PALETTE.card));
    p.ellipse(0, 0, r * 2 * Math.abs(Math.cos(TAU * f)), r * 2);
  }
  p.noFill();
  p.stroke(...PALETTE.gold, 140);
  p.strokeWeight(Math.max(0.6, r * 0.08));
  p.circle(0, 0, r * 2);
  p.pop();
}

/**
 * 초승달
 * 큰 원에서 옆으로 살짝 비켜 놓은 원을 빼는 방식.
 * 캔버스의 evenodd 채우기를 쓰면 두 원이 겹친 부분이 비워져서 초승달 모양이 남고,
 * 큰 원 밖으로 삐져나온 부분은 clip으로 잘라냄.
 * glow를 켜면 주변에 빛 번짐 추가
 */
export function drawCrescent(p: p5, x: number, y: number, r: number, glow: boolean): void {
  if (glow) {
    p.noStroke();
    for (let k = 3; k >= 1; k--) {
      p.fill(...MOON_GLOW, 22); // 차가운 달빛 번짐
      p.circle(x, y, r * 2 * (1 + k * 0.45));
    }
  }
  const ctx = p.drawingContext as CanvasRenderingContext2D;
  const ox = x + r * 0.42;
  const oy = y - r * 0.2;
  const or = r * 0.86;
  p.push(); // clip 쓰기 전에 저장 (p5 push로 해야 색 설정도 같이 저장됨)
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.moveTo(ox + or, oy);
  ctx.arc(ox, oy, or, 0, TAU);
  ctx.fillStyle = `rgb(${MOON.join(',')})`; // 달 몸통: 살짝 푸른 은빛
  ctx.fill('evenodd');
  p.pop(); // clip이랑 색 설정 원래대로
}

/**
 * 돌아가는 천체 원판 (섞기 화면 가운데 + 과거·현재·미래 자리 뒤 배경)
 * 바깥에서 안쪽 순서로:
 *   ① 바깥 궤도를 도는 행성 4개 + 상하좌우 반짝이는 별
 *   ② 금색 이중 고리 + 눈금 72개 (천천히 시계 방향으로 돎)
 *   ③ 달 모양 8칸 고리 (반대 방향으로 돎)
 *   ④ 안쪽 원판: 빛줄기 + 팔각 별자리 선 + 작은 행성들
 *   ⑤ 가운데 빛나는 초승달
 * 고리마다 도는 방향·속도를 다르게 해서 기계 장치처럼 보이게 했다.
 * t는 시간(ms). 0을 넣으면 멈춘 그림.
 */
export function drawCelestialWheel(p: p5, cx: number, cy: number, R: number, t: number): void {
  const gold = PALETTE.gold;
  const tones: RGB[] = [PALETTE.gold, PALETTE.sub, PALETTE.text, mix(PALETTE.gold, PALETTE.card, 0.35)];
  p.push();
  p.translate(cx, cy);

  // ① 바깥 궤도 + 행성 + 반짝이는 별
  p.noFill();
  p.stroke(...gold, 70);
  p.strokeWeight(1);
  p.circle(0, 0, R * 2.24);
  for (let k = 0; k < 4; k++) {
    const a = t * 0.00012 + k * p.HALF_PI + 0.5;
    drawPlanet(p, Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12, R * 0.04, tones[k]);
  }
  for (let k = 0; k < 4; k++) {
    const a = k * p.HALF_PI - p.HALF_PI;
    drawSparkle(p, Math.cos(a) * R, Math.sin(a) * R, R * 0.05, 230);
  }

  // ② 이중 고리 + 눈금
  p.noFill();
  p.stroke(...gold, 210);
  p.strokeWeight(Math.max(1, R * 0.012));
  p.circle(0, 0, R * 2);
  p.stroke(...gold, 120);
  p.strokeWeight(1);
  p.circle(0, 0, R * 1.9);
  p.push();
  p.rotate(t * 0.00004);
  for (let i = 0; i < 72; i++) {
    const a = (i * TAU) / 72;
    const len = i % 6 === 0 ? R * 0.06 : R * 0.025;
    p.stroke(...gold, i % 6 === 0 ? 200 : 110);
    p.line(Math.cos(a) * (R * 0.95 - len), Math.sin(a) * (R * 0.95 - len), Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95);
  }
  p.pop();

  // ③ 달의 위상 8칸 고리
  p.push();
  p.rotate(-t * 0.00007);
  p.noFill();
  p.stroke(...gold, 150);
  p.circle(0, 0, R * 1.76);
  p.circle(0, 0, R * 1.24);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8 - p.HALF_PI;
    const d = a + TAU / 16; // 칸 사이 구분선
    p.stroke(...gold, 110);
    p.line(Math.cos(d) * R * 0.62, Math.sin(d) * R * 0.62, Math.cos(d) * R * 0.88, Math.sin(d) * R * 0.88);
    const mx = Math.cos(a) * R * 0.75;
    const my = Math.sin(a) * R * 0.75;
    p.noFill();
    p.stroke(...PALETTE.sub, 90);
    p.circle(mx, my, R * 0.2);
    drawMoonPhase(p, mx, my, R * 0.065, i);
  }
  p.pop();

  // ④ 안쪽 원판
  p.noStroke();
  p.fill(...PALETTE.bg, 130);
  p.circle(0, 0, R * 1.2);
  p.noFill();
  p.stroke(...gold, 170);
  p.circle(0, 0, R * 1.2);
  p.stroke(...gold, 80);
  p.circle(0, 0, R * 1.13);
  p.push();
  p.rotate(t * 0.0001);
  p.stroke(...PALETTE.sub, 60);
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    p.line(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2, Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55);
  }
  // 팔각 별: 원 위 점 8개를 3칸씩 건너뛰면서 이으면 별 모양이 됨
  p.stroke(...gold, 70);
  const pt = (i: number) => {
    const a = (i * TAU) / 8;
    return [Math.cos(a) * R * 0.48, Math.sin(a) * R * 0.48] as const;
  };
  for (let i = 0; i < 8; i++) {
    const [x1, y1] = pt(i);
    const [x2, y2] = pt(i + 3);
    p.line(x1, y1, x2, y2);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8 + TAU / 16;
    const rr = i % 2 === 0 ? R * 0.42 : R * 0.3;
    drawPlanet(p, Math.cos(a) * rr, Math.sin(a) * rr, R * 0.026, tones[i % 4]);
  }
  p.pop();

  // ⑤ 가운데 초승달
  p.noFill();
  p.stroke(...gold, 130);
  p.circle(0, 0, R * 0.38);
  drawCrescent(p, 0, 0, R * 0.14, true);
  p.pop();
}
