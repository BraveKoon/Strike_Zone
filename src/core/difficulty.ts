/**
 * 판정 난이도 표시. 경계선(존 가장자리)에 가까울수록 어렵다.
 * 기준은 pitchGen.DIFFICULTY_BAND와 같은 |edgeMarginIn| 경계(0.5 / 1.5 / 3.5 inch).
 * 점수의 난이도 보너스(scoring.ts)는 이 구간과 무관하게 연속값이고, 여기는 화면 표시용 등급이다.
 */
export type Tier = 'easy' | 'medium' | 'hard' | 'extreme';

export interface TierInfo {
  tier: Tier;
  /** 별 개수 1~4 */
  stars: 1 | 2 | 3 | 4;
  label: string;
}

export function tierOf(edgeMarginIn: number): TierInfo {
  const m = Math.abs(edgeMarginIn);
  if (m < 0.5) return { tier: 'extreme', stars: 4, label: '아슬아슬' };
  if (m < 1.5) return { tier: 'hard', stars: 3, label: '어려움' };
  if (m < 3.5) return { tier: 'medium', stars: 2, label: '보통' };
  return { tier: 'easy', stars: 1, label: '쉬움' };
}

/** ★★★☆ 형태(항상 4칸) */
export const starsText = (stars: number): string => '★'.repeat(stars) + '☆'.repeat(4 - stars);
