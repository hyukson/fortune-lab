// p5 캔버스용 색상표
// p5 캔버스 안에서는 CSS 변수를 쓸 수 없어서 theme.css 색을 RGB로 적어 둡니다.
// (theme.css 색이 바뀌면 여기도 같이 바꿔주세요. 새 색은 만들지 않고, 투명도·섞기로만 변화를 줍니다)
//
// 사이트 디자인 "한지와 인주"에 맞춘 "먹색 카드": 먹(검정) 바탕 위에 한지색 선
//   → 한지색 페이지 위에 검은 카드가 놓인 느낌. 이름(gold 등)은 예전 코드와 맞추려고 그대로 둠
//
// [AI 사용 표시] Claude(AI)의 도움을 받아 작성

export type RGB = [number, number, number];

export const PALETTE: Record<'bg' | 'card' | 'gold' | 'goldHover' | 'text' | 'sub' | 'accent', RGB> = {
  bg: [27, 24, 21], // 먹 (--color-text) — 카드·카드 화면의 어두운 바탕
  card: [44, 39, 34], // 먹에 한지를 조금 섞은 색 — 카드 안쪽 판
  gold: [236, 229, 214], // 한지 (--color-bg) — 카드의 선·장식
  goldHover: [247, 243, 234], // 밝은 종이 (--color-paper) — 빛나는 곳
  text: [247, 243, 234], // 밝은 종이 (--color-paper) — 어두운 바탕 위 글자
  sub: [150, 141, 128], // 한지와 먹을 섞은 회색 — 보조 선·글자
  accent: [196, 55, 42], // 인주 빨강 (--color-gold #c4372a) — 카드 뒷면 포인트
};

/**
 * 별빛 노랑 (타로 카드의 별·반짝임 전용)
 * ⚠️ theme.css에 없는 색이라 "새 색 금지" 규칙의 예외입니다. (2026-12-14 장진영 결정, 팀 공유 필요)
 *   예전 공식 금색(#EBC47B)을 그대로 가져와 썼고, 타로 카드 그림 안의 별에만 씁니다.
 * - STAR: 빛 번짐(후광)에 쓰는 금빛
 * - STAR_LIGHT: 별 몸통 색. 금빛에 밝은 종이색을 섞어 너무 진하지 않게
 */
export const STAR: RGB = [235, 196, 123];
export const STAR_LIGHT: RGB = mix(STAR, PALETTE.goldHover, 0.35);

/**
 * 해·달·잔 전용 색 (별빛 노랑과 같은 이유로 규칙 예외, 타로 카드 그림 안에서만 사용)
 * - SUN_CORE: 해 원반. 노랑에 밝은 종이색을 섞어 튀지 않게 (따뜻한 연노랑)
 * - SUN_ORANGE: 해 빛 번짐·빛줄기. 부드러운 살구빛 주황 (바깥쪽 빛줄기는 인주 빨강 PALETTE.accent를 옅게 같이 씀)
 * - MOON / MOON_GLOW: 달 몸통 / 달빛 번짐. 살짝 푸른 은빛 (차가운 달빛)
 * - CUP_GOLD: 잔(컵). 연하고 은은하게 빛나는 금색 (symbols.ts에서 금빛 번짐을 같이 줌)
 */
export const SUN_CORE: RGB = mix([255, 212, 84], PALETTE.goldHover, 0.4);
export const SUN_ORANGE: RGB = mix([240, 138, 48], PALETTE.goldHover, 0.3);
export const MOON: RGB = [218, 228, 240];
export const MOON_GLOW: RGB = [158, 184, 214];
export const CUP_GOLD: RGB = mix(STAR, PALETTE.goldHover, 0.3);

/**
 * 캔버스 글꼴. ⚠️ p5는 글꼴 이름에 띄어쓰기가 있으면 전체를 따옴표로 감싸서
 * 'A, "B C"' 같은 목록이 깨집니다(글자 크기까지 무시됨) → 띄어쓰기 없이 적어야 합니다.
 */
export const CANVAS_FONT = 'Pretendard,system-ui,sans-serif'; // 본문용 (고딕)
export const CANVAS_SERIF = 'Georgia,serif'; // 카드 번호·영어 이름용 (클래식한 세리프)

/** 두 색 a, b를 t(0~1) 비율로 섞은 색 */
export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** 캔버스 2D API(drawingContext)에 넘길 'rgba(…)' 문자열 */
export function rgba(c: RGB, alpha: number): string {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;
}
