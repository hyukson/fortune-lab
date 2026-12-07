import type { MetricKey } from '../types';

// 관상 분석 연출 시간표 (초) — FaceCanvas(사진 위 연출)와 ScanStep(옆 체크리스트)이 같이 씀
//  얼굴 찾기 → 윤곽 → 삼정 → 부위 6곳을 하나씩 짚어 재기 → 정리
export const SCAN_FIND = { start: 0, end: 2.2 };
export const SCAN_CONTOUR = { start: 2.0, end: 3.2 };
export const SCAN_SAMJEONG = { start: 3.2, end: 4.6 };
export const PART_START = 4.6;
export const PART_SECONDS = 0.8; // 부위 하나를 짚는 시간
export const PART_ORDER: MetricKey[] = ['faceAspect', 'eyeTilt', 'eyeSpacing', 'noseWidth', 'mouthWidth', 'jawWidth'];
export const SCAN_SUMMARY = PART_START + PART_ORDER.length * PART_SECONDS; // 모든 측정선을 한꺼번에 보여 주는 시각
export const SCAN_SECONDS = SCAN_SUMMARY + 0.9; // 연출 전체 길이

/** 부위 i를 짚는 구간 */
export const partWindow = (i: number) => ({ start: PART_START + i * PART_SECONDS, end: PART_START + (i + 1) * PART_SECONDS });
