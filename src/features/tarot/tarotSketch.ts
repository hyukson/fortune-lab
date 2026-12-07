// 타로 리딩 화면 전체를 그리는 p5.js 스케치 (화면 전체 크기 캔버스)
//   ① 섞기 애니메이션 → ② 78장을 여러 줄 + 페이지로 깔기 → ③ 3장 고르기(과거·현재·미래 자리로 날아감)
//   → ④ 한 장씩 뒤집기
//
// [AI 사용 표시] 이 파일은 Claude(AI)의 도움을 받아 작성했습니다.
//
// 구조 설명
// - createTarotSketch(옵션)  →  P5Canvas에 넘길 sketch 함수를 만들어 돌려줍니다.
// - 진행 상황(s: TarotSession)은 바뀔 때마다 onChange로 React에 알려주고, React가 localStorage에 저장합니다.
// - 애니메이션 정보(날아가는 중, 뒤집히는 중 등)는 저장하지 않습니다.
//   → 새로고침하면 애니메이션 없이 "결과 상태" 그대로 다시 그려집니다.

import type p5 from 'p5';
import { drawMoonPhase } from './celestial';
import { DECK, DECK_SIZE, createShuffledDeck } from './deck';
import { drawCardBack, drawCardFront, fitText } from './drawCard';
import { CANVAS_FONT, type RGB } from './palette';

/**
 * 카드를 고르는 무대(배경·글씨·선) 색: 사이트 디자인 "한지와 인주"와 같은 값 (theme.css)
 * 카드 그림(PALETTE: 보라·금색)은 실물 카드처럼 그대로 두고, 카드가 놓이는 바탕만 한지로 바꿈
 */
const STAGE: Record<'bg' | 'ink' | 'sub' | 'accent', RGB> = {
  bg: [236, 229, 214], // --color-bg (한지)
  ink: [27, 24, 21], // --color-text (먹)
  sub: [94, 86, 75], // --color-sub
  accent: [196, 55, 42], // --color-gold (인주 빨강)
};
import { drawStar } from './symbols';
import { POSITION_LABELS, type TarotSession } from './storage';

type SketchOptions = {
  getInitial: () => TarotSession; // 캔버스가 만들어질 때 시작 상태를 가져오는 함수
  onChange: (s: TarotSession) => void; // 상태가 바뀔 때마다 호출 (React가 저장)
  reducedMotion: boolean; // 사용자가 "동작 줄이기"를 켰으면 애니메이션을 생략
};

/** 화면 배치 정보 (창 크기가 바뀔 때마다 다시 계산) */
type Layout = {
  w: number;
  h: number;
  side: number; // 좌우 화살표 자리 폭
  gap: number; // 카드 사이 간격
  cardW: number; // 깔린 카드 크기
  cardH: number;
  cols: number; // 한 페이지의 열 수
  rows: number; // 한 페이지의 줄 수
  perPage: number; // 한 페이지에 보이는 카드 수
  pages: number; // 전체 페이지 수
  gridLeft: number; // 카드 영역 왼쪽 x
  gridY: number; // 카드 영역 위쪽 y
  usedW: number; // 카드 영역 실제 너비
  usedH: number; // 카드 영역 실제 높이
  gridTop: number; // 카드 영역(여백 포함) 시작 y
  gridBottom: number; // 카드 영역 끝 y = 아래쪽 자리 영역 시작
  pageStride: number; // 한 페이지 넘길 때 이동하는 거리(px)
  slotW: number; // 과거·현재·미래 자리 카드 크기
  slotH: number;
  slotCY: number; // 자리 카드 중심 y
  slotXs: number[]; // 자리 카드 중심 x 3개
};

const TOP_BAR = 64; // 위쪽 HTML 버튼 줄 높이 (TarotPage.css의 .tarot-topbar와 맞춤)
const CARD_RATIO = 1.62; // 카드 세로/가로 비율

/**
 * 창 크기(w, h)에 맞춰 카드 크기·줄 수·페이지 수·자리 위치를 계산하는 함수.
 * 화면 위쪽 약 56%는 "깔린 카드", 아래쪽은 "과거·현재·미래 자리"로 씁니다.
 * 카드가 너무 작아지지 않게 최소 크기를 두고, 한 화면에 다 안 들어가면 여러 페이지로 나눕니다.
 * [AI 도움: Claude] 배치 계산 작성
 */
export function computeLayout(w: number, h: number): Layout {
  const narrow = w < 600;
  const side = narrow ? 34 : 56;
  const gap = narrow ? 6 : 10;
  const gridTop = TOP_BAR + 8;
  const gridBottom = Math.round(h * 0.56);
  const dotsH = 22; // 페이지 점 표시 자리
  const availW = w - side * 2;
  const availH = gridBottom - gridTop - dotsH;

  // 넓은 화면 기준으로 한 줄에 13장 정도 들어가게 하되, 너무 크거나 작지 않게 제한
  let cardW = Math.min(110, Math.max(44, (availW - gap * 12) / 13));
  let cardH = cardW * CARD_RATIO;
  // 세로 공간이 부족하면 최소 2줄은 들어가도록 줄임
  if (cardH * 2 + gap > availH) {
    cardH = Math.max(40, (availH - gap) / 2);
    cardW = cardH / CARD_RATIO;
  }
  const cols = Math.max(1, Math.floor((availW + gap) / (cardW + gap)));
  const rows = Math.max(1, Math.min(Math.ceil(DECK_SIZE / cols), Math.floor((availH + gap) / (cardH + gap))));
  const perPage = cols * rows;
  const pages = Math.ceil(DECK_SIZE / perPage);
  const usedW = cols * cardW + (cols - 1) * gap;
  const usedH = rows * cardH + (rows - 1) * gap;
  const gridLeft = (w - usedW) / 2;
  const gridY = gridTop + (availH - usedH) / 2;
  const pageStride = cols * (cardW + gap);

  // 아래쪽: 과거·현재·미래 자리 (위에 이름표, 아래에 카드 이름·안내 문구 공간)
  const labelH = 22;
  const nameH = 44;
  const hintH = 30;
  const area = h - gridBottom;
  const slotGap = narrow ? 12 : 28;
  const maxSlotW = (Math.min(w, 900) - 32 - slotGap * 2) / 3;
  const slotH = Math.max(60, Math.min(area - labelH - nameH - hintH - 16, maxSlotW * CARD_RATIO));
  const slotW = slotH / CARD_RATIO;
  const slotCY = gridBottom + labelH + 8 + slotH / 2;
  const slotXs = [-1, 0, 1].map((k) => w / 2 + k * (slotW + slotGap));

  return {
    w, h, side, gap, cardW, cardH, cols, rows, perPage, pages, gridLeft, gridY, usedW, usedH,
    gridTop, gridBottom, pageStride, slotW, slotH, slotCY, slotXs,
  };
}

/** 0~1 사이 값을 부드럽게(처음과 끝은 천천히) 바꾸는 함수 */
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** 0~1 사이 값을 끝에서 천천히 멈추게 바꾸는 함수 */
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Star = { x: number; y: number; r: number; phase: number; speed: number };
type Flight = { x: number; y: number; start: number }; // 깔린 자리 → 과거·현재·미래 자리로 날아가는 카드
type Press = { x: number; y: number; scroll: number; dragging: boolean }; // 누르기 시작한 위치(드래그 판별용)

/**
 * P5Canvas에 넘길 sketch 함수를 만드는 함수.
 * [AI 도움: Claude] 스케치 전체 구조 작성
 */
export function createTarotSketch(opts: SketchOptions) {
  return (p: p5) => {
    // ── 상태 ─────────────────────────────────────────
    let s: TarotSession = structuredClone(opts.getInitial()); // 저장되는 진행 상황
    let L: Layout; // 현재 화면 배치
    let canvasEl: HTMLCanvasElement; // 클릭이 캔버스에서 일어났는지 확인용

    // 애니메이션 시간(ms). 동작 줄이기 설정이면 0 → 즉시 완료
    const ms = (v: number) => (opts.reducedMotion ? 0 : v);
    const SHUFFLE_MS = ms(8000); // 섞기: 펼치기 → 고리 섞기 → 엇갈려 섞기 → 모이기 (drawShuffle 참고)
    const DEAL_MS = ms(450);
    const DEAL_STAGGER = ms(10);
    const FLY_MS = ms(650);
    const FLIP_MS = ms(700);

    let page = 0; // 목표 페이지
    let scrollPos = 0; // 현재 보이는 페이지 위치(소수 가능, 부드럽게 따라감)
    let shuffleStart = 0;
    let dealStart = -Infinity; // -Infinity = 애니메이션 없이 바로 제자리
    const flights: (Flight | null)[] = [null, null, null];
    const flipStarts = [-Infinity, -Infinity, -Infinity];
    let stars: Star[] = []; // 작은 별 (배경)
    let press: Press | null = null;
    let lastWheel = 0;

    /** 시작 시각과 길이로 진행률(0~1)을 구함. 길이가 0이거나 시작이 -Infinity면 1 */
    const progress = (start: number, dur: number) => (dur <= 0 ? 1 : clamp((p.millis() - start) / dur, 0, 1));

    /** 상태가 바뀌었음을 React에 알림 (복사본을 넘겨서 서로 영향 없게) */
    const emit = () => opts.onChange(structuredClone(s));

    // ── p5 기본 함수 ────────────────────────────────

    /**
     * 처음 한 번 실행: 화면 전체 크기 캔버스 생성, 배경 점 준비, 섞기 시작 시각 기록
     * [AI 도움: Claude]
     */
    p.setup = () => {
      const cnv = p.createCanvas(p.windowWidth, p.windowHeight);
      canvasEl = cnv.elt as HTMLCanvasElement;
      p.textFont(CANVAS_FONT);
      p.rectMode(p.CENTER);
      L = computeLayout(p.width, p.height);
      stars = Array.from({ length: 160 }, () => ({
        x: p.random(),
        y: p.random(),
        r: p.random(0.6, 2.2),
        phase: p.random(p.TWO_PI),
        speed: p.random(0.001, 0.003),
      }));
      if (s.phase === 'shuffle') shuffleStart = p.millis();
    };

    /** 창 크기가 바뀌면 캔버스와 배치를 다시 맞춤 (전체화면 전환 포함) */
    p.windowResized = () => {
      p.resizeCanvas(p.windowWidth, p.windowHeight);
      L = computeLayout(p.width, p.height);
      page = clamp(page, 0, L.pages - 1);
      scrollPos = page;
    };

    /**
     * 매 프레임 실행: 단계(phase)에 맞는 화면을 그림
     * [AI 도움: Claude]
     */
    p.draw = () => {
      const now = p.millis();
      drawStars(now);

      if (s.phase === 'shuffle') {
        drawShuffle(now);
        if (now - shuffleStart >= SHUFFLE_MS) finishShuffle();
        return;
      }

      // 드래그 중이 아니면 목표 페이지 쪽으로 부드럽게 이동
      if (!press?.dragging) scrollPos += (page - scrollPos) * (opts.reducedMotion ? 1 : 0.18);

      const hoverCard = s.phase === 'pick' ? hitGridCard(p.mouseX, p.mouseY) : -1;
      const hoverSlot = s.phase === 'reveal' ? hitSlot(p.mouseX, p.mouseY) : -1;
      const hoverArrow = hitArrow(p.mouseX, p.mouseY) !== 0;

      drawGrid(hoverCard);
      drawPager();
      drawSlots(hoverSlot);
      drawFlights();
      drawHint();
      p.cursor(hoverCard >= 0 || hoverSlot >= 0 || hoverArrow ? p.HAND : p.ARROW);
    };

    // ── 입력 처리 (마우스 + 터치 공용) ──────────────────
    // p5는 마우스 이벤트를 window 전체에서 받기 때문에, 캔버스 위에서 일어난 것만 처리합니다.
    // (안 그러면 위쪽 HTML 버튼을 눌러도 카드가 선택될 수 있음)

    /** 누르기 시작: 위치 기억 (나중에 클릭인지 드래그인지 구분) */
    p.mousePressed = (e?: object) => {
      if ((e as Event | undefined)?.target !== canvasEl) return;
      if (s.phase === 'shuffle') {
        finishShuffle(); // 섞는 중에 누르면 바로 섞기 완료
        return false;
      }
      press = { x: p.mouseX, y: p.mouseY, scroll: scrollPos, dragging: false };
      return false; // 터치 시 화면 스크롤·확대 방지
    };

    /** 누른 채 옆으로 밀기: 카드 페이지를 손가락/마우스를 따라 움직임 */
    p.mouseDragged = () => {
      if (!press) return;
      const dx = p.mouseX - press.x;
      if (!press.dragging && Math.abs(dx) > 10) press.dragging = true;
      if (press.dragging && L.pages > 1) {
        scrollPos = clamp(press.scroll - dx / L.pageStride, -0.3, L.pages - 1 + 0.3);
      }
      return false;
    };

    /** 손을 뗌: 많이 밀었으면 페이지 넘기기, 아니면 클릭으로 처리 */
    p.mouseReleased = () => {
      if (!press) return;
      const dx = p.mouseX - press.x;
      if (press.dragging) {
        if (dx < -50) page = clamp(page + 1, 0, L.pages - 1);
        else if (dx > 50) page = clamp(page - 1, 0, L.pages - 1);
      } else {
        handleTap(p.mouseX, p.mouseY);
      }
      press = null;
      return false;
    };

    /** 마우스 휠(또는 트랙패드)로 페이지 넘기기. 너무 빨리 넘어가지 않게 0.4초 간격 제한 */
    p.mouseWheel = (e?: object) => {
      const ev = e as WheelEvent;
      if (ev.target !== canvasEl || s.phase === 'shuffle') return;
      const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      if (Math.abs(d) > 4 && p.millis() - lastWheel > 400) {
        changePage(d > 0 ? 1 : -1);
        lastWheel = p.millis();
      }
      return false;
    };

    /** 키보드 ← → 로 페이지 넘기기 */
    p.keyPressed = () => {
      if (p.keyCode === p.LEFT_ARROW) changePage(-1);
      if (p.keyCode === p.RIGHT_ARROW) changePage(1);
    };

    // ── 동작(상태 변경) ───────────────────────────────

    /**
     * 섞기 완료: 이 순간 카드 순서와 정/역방향을 "확정"하고 저장합니다.
     * 이후로는 저장된 값만 쓰기 때문에 새로고침·이어하기를 해도 결과가 바뀌지 않습니다.
     * [AI 도움: Claude]
     */
    function finishShuffle() {
      if (s.phase !== 'shuffle') return;
      const { order, reversed } = createShuffledDeck();
      s = { ...s, phase: 'pick', order, reversed };
      dealStart = p.millis();
      emit();
    }

    /** 페이지를 d만큼(±1) 넘김 */
    function changePage(d: number) {
      page = clamp(page + d, 0, L.pages - 1);
    }

    /** 클릭(탭) 위치에 따라 화살표 / 카드 고르기 / 카드 뒤집기 중 하나를 실행 */
    function handleTap(mx: number, my: number) {
      const arrow = hitArrow(mx, my);
      if (arrow !== 0) return changePage(arrow);
      if (s.phase === 'pick') {
        const i = hitGridCard(mx, my);
        if (i >= 0) pickCard(i);
      } else if (s.phase === 'reveal') {
        const slot = hitSlot(mx, my);
        if (slot >= 0) flipCard(slot);
      }
    }

    /**
     * 깔린 카드 중 i번째를 고르는 함수.
     * 고른 순서대로 과거 → 현재 → 미래 자리에 놓이고, 이미 고른 카드는 다시 고를 수 없습니다(비복원).
     * [AI 도움: Claude]
     */
    function pickCard(i: number) {
      const id = s.order[i];
      if (s.picked.length >= 3 || s.picked.includes(id)) return;
      const pos = gridCardPos(i);
      const slot = s.picked.length;
      flights[slot] = { x: pos.x, y: pos.y, start: p.millis() };
      s.picked = [...s.picked, id];
      if (s.picked.length === 3) s.phase = 'reveal';
      emit();
    }

    /**
     * slot번째 자리(0=과거, 1=현재, 2=미래)의 카드를 뒤집는 함수. 3장 다 뒤집으면 done 단계로.
     * [AI 도움: Claude]
     */
    function flipCard(slot: number) {
      if (s.flipped[slot]) return;
      s.flipped = s.flipped.map((f, k) => (k === slot ? true : f));
      flipStarts[slot] = p.millis();
      if (s.flipped.every(Boolean)) s.phase = 'done';
      emit();
    }

    // ── 위치 계산 / 클릭 판정 ─────────────────────────

    /** i번째 깔린 카드의 현재 화면 중심 좌표 (페이지 스크롤 반영) */
    function gridCardPos(i: number) {
      const pageIdx = Math.floor(i / L.perPage);
      const inPage = i % L.perPage;
      const row = Math.floor(inPage / L.cols);
      const col = inPage % L.cols;
      return {
        x: L.gridLeft + (pageIdx - scrollPos) * L.pageStride + col * (L.cardW + L.gap) + L.cardW / 2,
        y: L.gridY + row * (L.cardH + L.gap) + L.cardH / 2,
      };
    }

    /** 마우스가 올라간 깔린 카드 번호(i)를 찾음. 없으면 -1 */
    function hitGridCard(mx: number, my: number): number {
      if (mx < L.gridLeft || mx > L.gridLeft + L.usedW) return -1;
      for (let i = 0; i < DECK_SIZE; i++) {
        if (s.picked.includes(s.order[i])) continue;
        const { x, y } = gridCardPos(i);
        if (Math.abs(mx - x) <= L.cardW / 2 && Math.abs(my - y) <= L.cardH / 2) return i;
      }
      return -1;
    }

    /** 마우스가 올라간 "뒤집을 수 있는" 자리 번호를 찾음. 없으면 -1 */
    function hitSlot(mx: number, my: number): number {
      for (let k = 0; k < 3; k++) {
        if (s.picked[k] === undefined || s.flipped[k] || isFlying(k)) continue;
        if (Math.abs(mx - L.slotXs[k]) <= L.slotW / 2 && Math.abs(my - L.slotCY) <= L.slotH / 2) return k;
      }
      return -1;
    }

    /** 좌우 화살표 위치 (페이지가 1개면 화살표 없음) */
    function arrowPos(dir: -1 | 1) {
      return {
        x: dir === -1 ? L.gridLeft - L.side / 2 : L.gridLeft + L.usedW + L.side / 2,
        y: L.gridY + L.usedH / 2,
        r: Math.min(18, L.side * 0.42),
      };
    }

    /** 화살표 클릭 판정: 왼쪽이면 -1, 오른쪽이면 1, 아니면 0 */
    function hitArrow(mx: number, my: number): number {
      if (L.pages <= 1 || s.phase === 'shuffle') return 0;
      for (const dir of [-1, 1] as const) {
        const a = arrowPos(dir);
        const enabled = dir === -1 ? page > 0 : page < L.pages - 1;
        if (enabled && p.dist(mx, my, a.x, a.y) <= a.r + 6) return dir;
      }
      return 0;
    }

    const isFlying = (k: number) => flights[k] !== null && progress(flights[k]!.start, FLY_MS) < 1;

    // ── 그리기 ───────────────────────────────────────

    /**
     * 배경: 한지색 바탕 + 아주 옅은 먹 점 (사이트 디자인 "한지와 인주")
     * [AI 도움: Claude]
     */
    function drawStars(now: number) {
      // 한지 바탕 + 먹으로 찍은 듯한 아주 옅은 점 (예전 밤하늘 대신)
      p.background(...STAGE.bg);
      p.noStroke();
      for (const st of stars) {
        const a = opts.reducedMotion ? 40 : 28 + 22 * Math.sin(now * st.speed + st.phase);
        p.fill(...STAGE.ink, a);
        p.circle(st.x * p.width, st.y * p.height, st.r);
      }
    }

    /**
     * 섞기 애니메이션 (약 8초, 네 단계)
     *   ① 펼치기(0~18%): 가운데 쌓인 카드 묶음이 하나씩 고리 모양으로 퍼져 나감
     *   ② 고리 섞기(18~45%): 비스듬히 기운 고리를 따라 돌며 섞임 (앞쪽 카드는 크고 진하게, 뒤쪽은 작고 흐리게 → 입체감)
     *   ③ 엇갈려 섞기(45~80%): 카드 절반(홀수 번째)이 바깥 고리로 나가 "반대 방향"으로 돌고,
     *      나머지는 바깥 고리에서 계속 돌아 서로 엇갈림 → 끝나면 다시 한 고리로 합쳐짐
     *   ④ 모이기(82~100%): 소용돌이치며 가운데로 모임 → 붉은 빛 고리가 퍼지면서 카드 깔기로 이어짐
     * 단계가 바뀔 때마다 가운데 붉은 빛이 한 번씩 크게 일렁임
     * [AI 도움: Claude]
     */
    function drawShuffle(now: number) {
      const t = now - shuffleStart;
      const u = clamp(t / Math.max(SHUFFLE_MS, 1), 0, 1); // 전체 진행률 0~1
      const { cx, cy, R, size } = shuffleGeom();

      // 단계별 진행률 (0~1)
      const spread = easeOutCubic(clamp(u / 0.18, 0, 1)); // ① 펼치기
      const crossIn = easeInOutCubic(clamp((u - 0.45) / 0.08, 0, 1)); // ③ 바깥 고리로 나가기
      const crossOut = easeInOutCubic(clamp((u - 0.72) / 0.08, 0, 1)); // ③ 다시 바깥으로 합쳐지기
      const cross = crossIn * (1 - crossOut); // 바깥 고리에 나가 있는 정도
      const crossTurn = easeInOutCubic(clamp((u - 0.45) / 0.35, 0, 1)); // ③ 반대 방향으로 감기는 양
      const gather = easeInOutCubic(clamp((u - 0.82) / 0.18, 0, 1)); // ④ 모이기
      // 빛 세기: 점점 강해지고, 단계가 바뀌는 순간(18%, 45%, 80%)마다 한 번씩 크게 일렁임
      const pulse = (c: number) => Math.exp(-Math.pow((u - c) / 0.035, 2));
      const glow = Math.min(1.3, 0.35 + 0.45 * u + 0.45 * (pulse(0.18) + pulse(0.45) + pulse(0.8)));

      // 고리를 도는 각도: 전체 3바퀴, 처음과 끝은 느리고 가운데가 빠름
      const spin = (1 - Math.cos(Math.PI * u)) / 2;
      const baseAngle = spin * p.TWO_PI * 3;

      const n = 26;
      const cards = Array.from({ length: n }, (_, i) => {
        const delay = (i / n) * 0.6; // 한 장씩 차례로 퍼지게
        const mySpread = clamp((spread - delay) / (1 - delay), 0, 1);
        const odd = i % 2 === 1;
        // 카드마다 반지름이 조금씩 숨 쉬듯 달라서 서로 엇갈리며 지나감
        const wobble = 1 + 0.12 * Math.sin(t * 0.002 + i * 1.7);
        const ring = odd ? 1 + 0.3 * cross : 1 - 0.04 * cross; // 엇갈릴 때: 홀수는 바깥 고리, 짝수는 원래 고리 (원판을 가리지 않게)
        const r = R * 1.22 * wobble * ring * easeOutCubic(mySpread) * (1 - gather);
        const a =
          baseAngle * (1 + (i % 3) * 0.15) +
          (i * p.TWO_PI) / n +
          (odd ? -crossTurn * p.TWO_PI * 2.2 : crossTurn * p.PI * 0.5) + // 홀수는 반대로 2바퀴 남짓
          gather * p.PI; // 모일 때 반 바퀴 더 감김
        const depth = Math.sin(a); // -1(뒤) ~ 1(앞)
        return { a, r, depth, i };
      });
      cards.sort((x, y) => x.depth - y.depth); // 뒤쪽 카드부터 그려야 앞쪽 카드가 위에 보임

      // 그리는 순서: 붉은 빛 → 뒤쪽 카드 → 가운데 원판 → 앞쪽 카드 (원판이 카드 고리 "안"에 있는 것처럼)
      drawRedMist(now, Math.min(1, glow));
      drawRedGlow(cx, cy, R, now, glow);
      drawRedSparkles(now, Math.min(1, glow));
      drawEmbers(cx, cy, R, now, Math.min(1, glow) * (1 - gather));
      cards.filter((c) => c.depth < 0).forEach((c) => drawShuffleCard(c, size, glow, gather));
      drawShuffleCenter(cx, cy, R * 0.66 * (1 - 0.2 * gather), now, Math.min(1, glow), 1 - 0.5 * gather);
      cards.filter((c) => c.depth >= 0).forEach((c) => drawShuffleCard(c, size, glow, gather));

      // 마지막 순간: 가운데에서 붉은 빛 고리가 퍼짐
      if (gather > 0.6) drawFlashRing(cx, cy, R, (gather - 0.6) / 0.4);

      // 안내 문구 (단계에 따라 바뀜, 점이 하나씩 늘어남)
      const dots = '.'.repeat(1 + (Math.floor(t / 400) % 3));
      const msg =
        u < 0.18
          ? '카드를 펼치고 있어요'
          : u < 0.45
            ? '마음을 담아 섞고 있어요'
            : u < 0.82
              ? '운명의 실이 엇갈리고 있어요'
              : '운명의 카드가 모이고 있어요';
      p.noStroke();
      p.textAlign(p.CENTER, p.CENTER);
      p.fill(...STAGE.ink);
      p.textSize(20);
      p.text(msg + dots, cx, p.height - 90);
      p.fill(...STAGE.sub);
      p.textSize(14);
      p.text('화면을 누르면 바로 섞기를 마쳐요', cx, p.height - 62);
    }

    /**
     * 섞기 화면 배치를 화면 크기에 맞춰 계산 (여백 없이 꽉 차게)
     * - 위쪽 버튼 줄(64px)과 아래 안내 문구(약 130px)를 뺀 높이 안에서 가장 크게
     * - 카드 고리는 세로로 눕힌 타원이라, 가로가 남으면 sx배 만큼 옆으로 더 넓게 펼침
     * 반환: 가운데(cx, cy), 고리 기준 반지름 R, 가로 늘림 sx, 카드 너비 size
     * [AI 도움: Claude]
     */
    function shuffleGeom() {
      const top = 64;
      const bottom = p.height - 130;
      const H = bottom - top;
      const cx = p.width / 2;
      const cy = top + H / 2;
      const size = clamp(H * 0.17, 56, 130);
      // 가장 바깥 카드(고리 1.22배 × 흔들림 1.12 × 바깥 고리 1.3)가 위아래로 넘치지 않는 반지름
      const R = Math.max(60, (H / 2 - size * 0.85) / (1.22 * 1.12 * 1.3 * 0.62));
      const outerX = R * 1.22 * 1.12 * 1.3;
      const sx = clamp((p.width / 2 - size * 0.7 - 16) / outerX, 0.6, 1.6);
      return { cx, cy, R, sx, size };
    }

    /**
     * 배경 전체의 붉은 기운 (power: 0~1 세기)
     *   ① 화면 전체에 가운데가 붉고 가장자리로 갈수록 옅어지는 큰 빛
     *   ② 먹이 번지듯 커다란 붉은 안개 5덩이가 화면 위를 아주 천천히 떠다님
     *   ③ 화면 네 모서리를 살짝 붉게 물들임 (비네트)
     * [AI 도움: Claude]
     */
    function drawRedMist(now: number, power: number) {
      const ctx = p.drawingContext as CanvasRenderingContext2D;
      const [r, g, b] = STAGE.accent;
      const W = p.width;
      const H = p.height;
      const tm = opts.reducedMotion ? 0 : now;
      const blob = (x: number, y: number, rad: number, a: number) => {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
        grad.addColorStop(0, `rgba(${r},${g},${b},${a})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      };
      p.push();
      // ① 화면 전체의 큰 붉은 빛 (숨 쉬듯 일렁임)
      blob(W / 2, H / 2, Math.max(W, H) * 0.75, 0.16 * power * (0.85 + 0.15 * Math.sin(tm * 0.0015)));
      // ② 떠다니는 붉은 안개
      for (let i = 0; i < 5; i++) {
        const x = W * (0.5 + 0.38 * Math.sin(tm * 0.00011 * (1 + i * 0.2) + i * 1.9));
        const y = H * (0.5 + 0.3 * Math.cos(tm * 0.00009 * (1 + i * 0.25) + i * 2.7));
        blob(x, y, Math.min(W, H) * (0.35 + 0.08 * (i % 3)), 0.11 * power);
      }
      // ③ 네 모서리 비네트
      for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) blob(x, y, Math.min(W, H) * 0.55, 0.14 * power);
      p.pop(); // ctx를 직접 칠한 뒤 p5 색 설정 원래대로
    }

    /**
     * 화면 곳곳의 붉은 반짝이: 십자 모양 빛이 제자리에서 깜빡이며 천천히 위로 떠오름 (power: 0~1 세기)
     * 위치는 번호로 정해지는 값(황금비 간격)이라 매 프레임 같은 자리에 있음
     * [AI 도움: Claude]
     */
    function drawRedSparkles(now: number, power: number) {
      const top = 70;
      const H = p.height - 140 - top;
      p.noStroke();
      for (let i = 0; i < 46; i++) {
        const fx = (i * 0.618034) % 1; // 가로 위치 0~1 (고르게 흩어짐)
        const drift = opts.reducedMotion ? 0 : now * 0.000012 * (1 + (i % 3) * 0.5);
        const fy = (((i * 0.381966 + 0.13) % 1) - drift + 10) % 1; // 천천히 위로, 위로 넘으면 아래에서 다시
        const x = 12 + fx * (p.width - 24);
        const y = top + fy * H;
        const tw = Math.pow(0.5 + 0.5 * Math.sin(now * 0.003 * (1 + (i % 4) * 0.3) + i * 2.1), 3); // 반짝 (대부분 어둡고 가끔 밝음)
        const a = 255 * power * (0.15 + 0.85 * tw);
        const s = 3 + (i % 4) * 1.6 + tw * 3;
        p.fill(...STAGE.accent, a);
        p.quad(x - s, y, x, y - s * 0.16, x + s, y, x, y + s * 0.16); // 가로 빛줄기
        p.quad(x, y - s, x + s * 0.16, y, x, y + s, x - s * 0.16, y); // 세로 빛줄기
        p.circle(x, y, s * 0.35);
      }
    }

    /**
     * 섞이는 카드 한 장 그리기 (고리 위치 · 기울기 · 앞뒤 크기 · 붉은 빛 테두리)
     * [AI 도움: Claude]
     */
    function drawShuffleCard(c: { a: number; r: number; depth: number; i: number }, size: number, glow: number, gather: number) {
      const { cx, cy, sx } = shuffleGeom();
      {
        const scale = 0.82 + 0.2 * (c.depth + 1) / 2; // 앞쪽일수록 큼
        p.push();
        p.translate(cx + Math.cos(c.a) * c.r * sx, cy + Math.sin(c.a) * c.r * 0.62); // 고리를 비스듬히 눕힘 (가로는 화면 폭에 맞춰 sx배)
        p.rotate(Math.cos(c.a) * 0.35 * (1 - gather) + (c.i % 5 - 2) * 0.03); // 살짝 기울어진 채 돎
        p.scale(scale);
        // 앞쪽 카드일수록 둘레에 붉은 빛이 번짐 (빛만 남도록 같은 크기 판을 먼저 그리고 그 위에 카드)
        const halo = glow * (1 - gather) * Math.max(0, c.depth);
        {
          // 모든 카드에 그림자 (앞쪽 카드는 붉은 빛, 나머지는 먹색 그림자) → 붉은 배경에서도 카드가 떠 보임
          const ctx = p.drawingContext as CanvasRenderingContext2D;
          p.push();
          if (halo > 0.05) {
            ctx.shadowColor = `rgba(${STAGE.accent.join(',')},${0.9 * halo})`;
            ctx.shadowBlur = 26 * halo;
          } else {
            ctx.shadowColor = `rgba(${STAGE.ink.join(',')},0.35)`;
            ctx.shadowBlur = 14;
            ctx.shadowOffsetY = 5;
          }
          p.noStroke();
          p.fill(...STAGE.ink);
          p.rect(0, 0, size, size * CARD_RATIO, size * 0.07);
          p.pop();
        }
        drawCardBack(p, size, size * CARD_RATIO);
        // 뒤쪽 카드는 한지색을 얇게 덮어 흐리게
        if (c.depth < 0) {
          p.noStroke();
          p.fill(...STAGE.bg, 22 * -c.depth); // 너무 흐리면 카드가 안 보여서 아주 살짝만
          p.rect(0, 0, size + 2, size * CARD_RATIO + 2, size * 0.07);
        }
        p.pop();
      }
    }

    /**
     * 섞기 화면 가운데의 큰 원판 (r: 원판 반지름, glow: 붉은 빛 세기, alpha: 전체 진하기)
     *   바깥: 두 겹 먹선 고리 + 천천히 도는 붉은 점 12개
     *   그 안: 반대로 도는 달의 위상 8개 (초승달 → 보름달 → 그믐달)
     *   그 안: 붉은 팔각 별 (8개 점을 3칸씩 건너 이음) + 가는 빛줄기 24개
     *   한가운데: 인주 도장 "運"(운) — 숨 쉬듯 살짝 커졌다 작아짐
     * [AI 도움: Claude]
     */
    function drawShuffleCenter(cx: number, cy: number, r: number, now: number, glow: number, alpha: number) {
      const tm = opts.reducedMotion ? 0 : now;
      p.push();
      p.translate(cx, cy);

      // 원판 바탕: 한지색을 살짝 밝게 깔아서 붉은 빛 위에서도 선이 잘 보이게
      p.noStroke();
      p.fill(...STAGE.bg, 170 * alpha);
      p.circle(0, 0, r * 2);

      // ① 바깥 두 겹 고리
      p.noFill();
      p.stroke(...STAGE.ink, 200 * alpha);
      p.strokeWeight(1.6);
      p.circle(0, 0, r * 2);
      p.stroke(...STAGE.ink, 110 * alpha);
      p.strokeWeight(1);
      p.circle(0, 0, r * 1.86);

      // 바깥 고리 사이 눈금 48개 + 붉은 점 12개 (천천히 시계 방향)
      p.push();
      p.rotate(tm * 0.00025);
      for (let i = 0; i < 48; i++) {
        const a = (i * p.TWO_PI) / 48;
        const r0 = i % 4 === 0 ? r * 0.9 : r * 0.95;
        p.stroke(...STAGE.ink, (i % 4 === 0 ? 170 : 90) * alpha);
        p.line(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r * 0.985, Math.sin(a) * r * 0.985);
      }
      p.noStroke();
      for (let i = 0; i < 12; i++) {
        const a = (i * p.TWO_PI) / 12 + p.PI / 12;
        p.fill(...STAGE.accent, (150 + 100 * glow) * alpha);
        p.circle(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, r * 0.035);
      }
      p.pop();

      // ② 달의 위상 8개 (반시계 방향)
      p.push();
      p.rotate(-tm * 0.0004);
      p.noFill();
      p.stroke(...STAGE.ink, 70 * alpha);
      p.circle(0, 0, r * 1.5);
      for (let i = 0; i < 8; i++) {
        const a = (i * p.TWO_PI) / 8 - p.HALF_PI;
        drawMoonPhase(p, Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, r * 0.075, i);
      }
      p.pop();

      // ③ 붉은 팔각 별 + 가는 빛줄기 (시계 방향, 조금 빠르게)
      p.push();
      p.rotate(tm * 0.0006);
      p.stroke(...STAGE.ink, 60 * alpha);
      p.strokeWeight(1);
      for (let i = 0; i < 24; i++) {
        const a = (i * p.TWO_PI) / 24;
        p.line(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      }
      p.stroke(...STAGE.accent, (110 + 120 * glow) * alpha);
      p.strokeWeight(1.4);
      const pt = (k: number) => [Math.cos((k * p.TWO_PI) / 8) * r * 0.56, Math.sin((k * p.TWO_PI) / 8) * r * 0.56];
      for (let k = 0; k < 8; k++) {
        const [x1, y1] = pt(k);
        const [x2, y2] = pt(k + 3);
        p.line(x1, y1, x2, y2);
      }
      p.noFill();
      p.stroke(...STAGE.ink, 120 * alpha);
      p.strokeWeight(1);
      p.circle(0, 0, r * 0.62);
      p.pop();

      // ④ 한가운데 인주 도장 "運"
      const beat = 1 + 0.05 * Math.sin(tm * 0.005);
      const sealR = r * 0.2 * beat;
      const ctx = p.drawingContext as CanvasRenderingContext2D;
      p.push();
      ctx.shadowColor = `rgba(${STAGE.accent.join(',')},${0.8 * glow})`;
      ctx.shadowBlur = 30 * glow;
      p.noStroke();
      p.fill(...STAGE.accent, 255 * alpha);
      p.circle(0, 0, sealR * 2);
      p.pop();
      p.push();
      p.noFill();
      p.stroke(...STAGE.bg, 200 * alpha);
      p.strokeWeight(1.2);
      p.circle(0, 0, sealR * 1.7); // 도장 안쪽 테두리
      ctx.fillStyle = `rgba(${STAGE.bg.join(',')},${alpha})`;
      ctx.font = `900 ${Math.round(sealR * 1.05)}px "Noto Serif KR", serif`; // 띄어쓰기 있는 글꼴은 ctx로 직접 (p5 글꼴 버그 회피)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('運', 0, sealR * 0.06);
      p.pop();

      p.pop();
    }

    /**
     * 가운데의 붉은 빛: 인주 빨강 원형 그라데이션이 숨 쉬듯 커졌다 작아짐 (power: 0~1 세기)
     * [AI 도움: Claude]
     */
    function drawRedGlow(cx: number, cy: number, R: number, now: number, power: number) {
      const ctx = p.drawingContext as CanvasRenderingContext2D;
      const breath = 1 + 0.08 * Math.sin(now * 0.004);
      const radius = R * 1.35 * breath;
      const [r, g, b] = STAGE.accent;
      p.push();
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, `rgba(${r},${g},${b},${0.65 * power})`);
      grad.addColorStop(0.4, `rgba(${r},${g},${b},${0.3 * power})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius, radius * 0.75, 0, 0, p.TWO_PI);
      ctx.fill();
      p.pop(); // p5 색 설정을 원래대로 (ctx를 직접 칠한 뒤에는 꼭 pop)
    }

    /**
     * 붉은 불씨: 고리를 따라 천천히 돌며 깜빡이는 작은 빨간 점들 (power: 0~1 세기)
     * [AI 도움: Claude]
     */
    function drawEmbers(cx: number, cy: number, R: number, now: number, power: number) {
      if (power <= 0.01) return;
      p.noStroke();
      for (let i = 0; i < 28; i++) {
        const a = now * 0.0006 * (1 + (i % 4) * 0.25) + i * 2.399; // 2.399 ≈ 황금각: 고르게 흩어짐
        const rr = R * (0.55 + 0.75 * ((i * 37) % 100) / 100);
        const twinkle = 0.5 + 0.5 * Math.sin(now * 0.006 + i * 1.3);
        p.fill(...STAGE.accent, 200 * power * twinkle);
        p.circle(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.55, 2 + (i % 3));
      }
    }

    /** 섞기 마지막에 가운데에서 퍼지는 붉은 빛 고리 (k: 0→1) */
    function drawFlashRing(cx: number, cy: number, R: number, k: number) {
      p.noFill();
      p.stroke(...STAGE.accent, 220 * (1 - k));
      p.strokeWeight(3 * (1 - k) + 1);
      p.ellipse(cx, cy, R * 2.6 * easeOutCubic(k), R * 2.6 * 0.6 * easeOutCubic(k));
      p.noStroke();
    }

    /**
     * 먹선으로 그린 원판: 두 겹 원 + 바깥 눈금 24개 + 가운데 붉은 점 (천천히 돎)
     * 한지 바탕에서 예전 천체 원판(어두운 색)이 탁해 보여서 선만으로 다시 그림
     */
    function drawInkWheel(cx: number, cy: number, R: number, t: number, alpha: number) {
      p.push();
      p.translate(cx, cy);
      p.noFill();
      p.stroke(...STAGE.ink, 150 * alpha);
      p.strokeWeight(1);
      p.circle(0, 0, R * 2);
      p.stroke(...STAGE.ink, 90 * alpha);
      p.circle(0, 0, R * 1.84);
      p.circle(0, 0, R * 0.9);
      p.rotate(t * 0.00012);
      p.stroke(...STAGE.ink, 140 * alpha);
      for (let i = 0; i < 24; i++) {
        const a = (i * p.TWO_PI) / 24;
        const r0 = i % 6 === 0 ? R * 0.86 : R * 0.93;
        p.line(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * R, Math.sin(a) * R);
      }
      p.noStroke();
      p.fill(...STAGE.accent, 230 * alpha);
      p.circle(0, 0, R * 0.08);
      p.pop();
    }

    /** 점선 빈 칸 (이미 고른 카드 자리, 아직 비어 있는 과거·현재·미래 자리) */
    function drawEmptyOutline(x: number, y: number, w: number, h: number, alpha: number) {
      const ctx = p.drawingContext as CanvasRenderingContext2D;
      p.noFill();
      p.stroke(...STAGE.sub, alpha);
      p.strokeWeight(1.5);
      ctx.setLineDash([6, 6]);
      p.rect(x, y, w, h, w * 0.07);
      ctx.setLineDash([]);
    }

    /** 마우스를 올린 카드 표시: 붉은 테두리 (인주 빨강) */
    function drawGlow(w: number, h: number) {
      p.noFill();
      p.stroke(...STAGE.accent);
      p.strokeWeight(2.5);
      p.rect(0, 0, w + 10, h + 10, w * 0.1);
      p.noStroke();
    }

    /**
     * 깔린 카드 78장 그리기.
     * - 지금 보이는 페이지 근처 카드만 그려서 가볍게 유지
     * - 이미 고른 카드는 점선 빈 칸으로 표시
     * - 섞기 직후에는 가운데에서 하나씩 제자리로 날아가는 "카드 깔기" 효과
     * [AI 도움: Claude]
     */
    function drawGrid(hover: number) {
      const ctx = p.drawingContext as CanvasRenderingContext2D;
      const clipL = L.gridLeft - 12;
      const clipR = L.gridLeft + L.usedW + 12;
      p.push(); // p5 push = 캔버스 save + p5 스타일 저장
      ctx.beginPath();
      ctx.rect(clipL, L.gridTop - 6, clipR - clipL, L.gridBottom - L.gridTop);
      ctx.clip(); // 카드 영역 밖(화살표 쪽)으로 삐져나온 카드는 안 보이게 자르기

      const dim = s.phase !== 'pick';
      for (let i = 0; i < DECK_SIZE; i++) {
        const pos = gridCardPos(i);
        if (pos.x + L.cardW / 2 < clipL || pos.x - L.cardW / 2 > clipR) continue;
        if (s.picked.includes(s.order[i])) {
          drawEmptyOutline(pos.x, pos.y, L.cardW, L.cardH, 60);
          continue;
        }
        const e = easeOutCubic(progress(dealStart + (i % L.perPage) * DEAL_STAGGER, DEAL_MS));
        const x = p.lerp(p.width / 2, pos.x, e);
        const y = p.lerp(L.gridBottom, pos.y, e) - (i === hover ? L.cardH * 0.07 : 0);
        p.push();
        p.translate(x, y);
        if (i === hover) drawGlow(L.cardW, L.cardH);
        drawCardBack(p, L.cardW, L.cardH);
        if (dim) {
          // 3장을 다 골랐으면 깔린 카드는 어둡게 (뒤집기에 집중)
          p.noStroke();
          p.fill(...STAGE.bg, 170);
          p.rect(0, 0, L.cardW + 2, L.cardH + 2, L.cardW * 0.07);
        }
        p.pop();
      }
      p.pop(); // 잘라내기(clip)·색 설정 원상복구
    }

    /** 좌우 화살표 + 페이지 점(●○○) */
    function drawPager() {
      if (L.pages <= 1) return;
      for (const dir of [-1, 1] as const) {
        const a = arrowPos(dir);
        const enabled = dir === -1 ? page > 0 : page < L.pages - 1;
        p.noFill();
        p.stroke(...STAGE.ink, enabled ? 230 : 60);
        p.strokeWeight(1.5);
        p.circle(a.x, a.y, a.r * 2);
        p.strokeWeight(2);
        const k = a.r * 0.35;
        // 꺾쇠 끝이 누르는 방향을 가리키게 (왼쪽 버튼 ‹ , 오른쪽 버튼 ›)
        p.line(a.x - k * 0.5 * dir, a.y - k, a.x + k * 0.5 * dir, a.y);
        p.line(a.x + k * 0.5 * dir, a.y, a.x - k * 0.5 * dir, a.y + k);
      }
      const dotY = L.gridY + L.usedH + 14;
      p.noStroke();
      for (let k = 0; k < L.pages; k++) {
        const x = p.width / 2 + (k - (L.pages - 1) / 2) * 16;
        if (k === page) p.fill(...STAGE.ink);
        else p.fill(...STAGE.sub, 90);
        p.circle(x, dotY, k === page ? 8 : 6);
      }
    }

    /**
     * 과거·현재·미래 자리 3개 그리기 + 뒤집기 애니메이션.
     * 뒤집기 원리: 가로 크기를 cos 곡선으로 1 → 0 → 1로 바꾸면서,
     *   가운데(0이 되는 순간)를 지나면 뒷면 대신 앞면을 그립니다 → 3D로 도는 것처럼 보임.
     * [AI 도움: Claude]
     */
    function drawSlots(hoverSlot: number) {
      drawSlotBackdrop();
      p.textAlign(p.CENTER, p.CENTER);
      for (let k = 0; k < 3; k++) {
        const x = L.slotXs[k];
        const y = L.slotCY;

        p.noStroke();
        p.fill(...STAGE.accent);
        p.textSize(15);
        p.text(POSITION_LABELS[k], x, y - L.slotH / 2 - 16);

        const id = s.picked[k];
        if (id === undefined || isFlying(k)) {
          drawEmptyOutline(x, y, L.slotW, L.slotH, 120);
          continue;
        }

        const t = s.flipped[k] ? easeInOutCubic(progress(flipStarts[k], FLIP_MS)) : 0;
        const scaleX = Math.max(Math.abs(Math.cos(Math.PI * t)), 0.001);
        const lift = Math.sin(Math.PI * t) * L.slotH * 0.06 + (k === hoverSlot ? 6 : 0);

        p.push();
        p.translate(x, y - lift);
        if (k === hoverSlot) drawGlow(L.slotW, L.slotH);
        p.scale(scaleX, 1);
        if (t < 0.5) drawCardBack(p, L.slotW, L.slotH);
        else drawCardFront(p, DECK[id], L.slotW, L.slotH, s.reversed[id]);
        p.pop();

        // 카드 아래 글자: 뒤집기 완료 → 카드 이름 + 정/역방향, 아직이면 안내
        const textY = y + L.slotH / 2 + 16;
        p.noStroke();
        if (s.flipped[k] && t >= 1) {
          p.fill(...STAGE.ink);
          fitText(p, DECK[id].nameKo, x, textY, L.slotW + 24, 15);
          p.fill(...(s.reversed[id] ? STAGE.accent : STAGE.sub));
          p.textSize(13);
          p.text(s.reversed[id] ? '역방향' : '정방향', x, textY + 20);
        } else if (s.phase === 'reveal' && !s.flipped[k]) {
          p.fill(...STAGE.sub);
          p.textSize(13);
          p.text('눌러서 뒤집기', x, textY);
        }
      }
    }

    /**
     * 과거·현재·미래 자리 뒤 배경:
     *   ① 흐릿하게 도는 큰 천체 원판 (카드 영역 위로는 안 넘어가게 잘라냄)
     *   ② 고른 카드끼리 별자리처럼 금색 선으로 연결 + 선 가운데 작은 별
     * [AI 도움: Claude]
     */
    function drawSlotBackdrop() {
      const ctx = p.drawingContext as CanvasRenderingContext2D;
      p.push(); // p5 push = 캔버스 save + p5 스타일 저장
      ctx.beginPath();
      ctx.rect(0, L.gridBottom, p.width, p.height - L.gridBottom);
      ctx.clip();
      const R = Math.min(p.width * 0.42, (p.height - L.gridBottom) * 0.62);
      drawInkWheel(p.width / 2, L.slotCY, R, opts.reducedMotion ? 0 : p.millis(), 0.35);
      p.pop(); // 잘라내기(clip)·색 설정 원상복구

      const placed = s.picked.filter((_, k) => !isFlying(k)).length;
      p.stroke(...STAGE.ink, 120);
      p.strokeWeight(1.2);
      for (let k = 0; k < placed - 1; k++) {
        p.line(L.slotXs[k], L.slotCY, L.slotXs[k + 1], L.slotCY);
      }
      for (let k = 0; k < placed - 1; k++) {
        p.noStroke();
        p.fill(...STAGE.accent);
        drawStar(p, (L.slotXs[k] + L.slotXs[k + 1]) / 2, L.slotCY, 5, 2, 4);
      }
    }

    /**
     * 고른 카드가 깔린 자리에서 과거·현재·미래 자리로 포물선을 그리며 날아가는 애니메이션
     * [AI 도움: Claude]
     */
    function drawFlights() {
      for (let k = 0; k < 3; k++) {
        const f = flights[k];
        if (!f) continue;
        const raw = progress(f.start, FLY_MS);
        if (raw >= 1) {
          flights[k] = null;
          continue;
        }
        const t = easeInOutCubic(raw);
        p.push();
        p.translate(p.lerp(f.x, L.slotXs[k], t), p.lerp(f.y, L.slotCY, t) - Math.sin(Math.PI * raw) * 50);
        p.rotate(Math.sin(Math.PI * raw) * 0.25);
        drawCardBack(p, p.lerp(L.cardW, L.slotW, t), p.lerp(L.cardH, L.slotH, t));
        p.pop();
      }
    }

    /** 화면 맨 아래 안내 문구 (단계별로 다름) */
    function drawHint() {
      let msg = '';
      if (s.phase === 'pick') {
        msg = `마음이 가는 카드를 ${3 - s.picked.length}장 더 골라주세요`;
        if (L.pages > 1) msg += '  ·  ◀ ▶ 또는 옆으로 밀어서 넘기기';
      } else if (s.phase === 'reveal') {
        msg = '카드를 눌러 한 장씩 뒤집어 보세요';
      } else if (s.phase === 'done') {
        msg = '세 장을 모두 확인했어요 · 오른쪽 위 [해석 보기]를 눌러 보세요';
      }
      p.noStroke();
      p.fill(...STAGE.ink);
      p.textAlign(p.CENTER, p.CENTER);
      fitText(p, msg, p.width / 2, p.height - 20, p.width - 32, 15);
      if (s.phase === 'pick') {
        // 남은 장수를 작은 별로도 표시
        for (let k = 0; k < 3; k++) {
          p.fill(...STAGE.accent, k < s.picked.length ? 255 : 60);
          drawStar(p, p.width / 2 + (k - 1) * 18, p.height - 44, 6, 2.5, 4);
        }
      }
    }
  };
}
