import { describe, expect, it } from 'vitest';
import { starsText, tierOf } from '../src/core/difficulty';
import { MAX_PITCH_SCORE, roundBreakdowns, scoreBreakdown, scorePitch } from '../src/core/scoring';
import { computePlayerRanking, topPercent, PLAYER_TOP_ROUNDS, type PlayerWeekRow } from '../src/core/ranking';
import { DIFFICULTY_BAND } from '../src/core/pitchGen';

describe('난이도 등급', () => {
  it('경계값: 0.5 / 1.5 / 3.5 inch에서 등급이 바뀐다(부호 무관)', () => {
    expect(tierOf(0.1).tier).toBe('extreme');
    expect(tierOf(-0.49).tier).toBe('extreme');
    expect(tierOf(0.5).tier).toBe('hard');
    expect(tierOf(-1.49).tier).toBe('hard');
    expect(tierOf(1.5).tier).toBe('medium');
    expect(tierOf(3.49).tier).toBe('medium');
    expect(tierOf(3.5).tier).toBe('easy');
    expect(tierOf(-9).stars).toBe(1);
  });
  it('pitchGen의 난이도 밴드 경계와 같은 기준을 쓴다', () => {
    expect(DIFFICULTY_BAND.hard[0]).toBe(0.5);
    expect(DIFFICULTY_BAND.hard[1]).toBe(1.5);
    expect(DIFFICULTY_BAND.medium[1]).toBe(3.5);
  });
  it('별 표시는 항상 4칸', () => {
    expect(starsText(3)).toBe('★★★☆');
    expect(starsText(1)).toBe('★☆☆☆');
  });
});

describe('점수 분해', () => {
  it('항목 합 = 총점 = scorePitch, 오답은 전부 0', () => {
    const a = { correct: true, edgeMarginIn: -0.3, rtMs: 800, combo: 3 };
    const b = scoreBreakdown(a);
    expect(b.base + b.difficulty + b.speed + b.combo).toBe(b.total);
    expect(b.total).toBe(scorePitch(a));
    expect(scoreBreakdown({ ...a, correct: false, combo: 0 })).toEqual({ base: 0, difficulty: 0, speed: 0, combo: 0, total: 0 });
  });
  it('어려운 공(경계선)일수록 난이도 보너스가 크고, 쉬운 공은 0', () => {
    const at = (m: number) => scoreBreakdown({ correct: true, edgeMarginIn: m, rtMs: 4000, combo: 1 }).difficulty;
    expect(at(0)).toBe(100);
    expect(at(0.5)).toBeGreaterThan(at(1.5));
    expect(at(1.5)).toBeGreaterThan(at(3.5));
    expect(at(4)).toBe(0);
    expect(at(9)).toBe(0);
  });
  it('최대 점수는 290', () => {
    expect(scoreBreakdown({ correct: true, edgeMarginIn: 0, rtMs: 0, combo: 5 }).total).toBe(MAX_PITCH_SCORE);
  });
  it('한 판 분해: 연속 정답을 순서대로 계산하고 오답에서 끊긴다', () => {
    const rs = [true, true, false, true, true].map((correct) => ({ correct, edgeMarginIn: -1, rtMs: 2000 }));
    const bds = roundBreakdowns(rs);
    expect(bds.map((b) => b.combo)).toEqual([0, 10, 0, 0, 10]);
    expect(bds[2].total).toBe(0);
  });
});

const row = (id: string, scores: number[], team: string | null = 'lg'): PlayerWeekRow => ({
  userId: id,
  nickname: id,
  teamId: team,
  rounds: scores.map((score) => ({ score, correct: Math.min(5, Math.round(score / 250)), attempts: 5 })),
});

describe('개인 랭킹', () => {
  it('상위 N판의 합만 반영한다(많이 한다고 무한정 유리하지 않음)', () => {
    const many = row('many', Array(40).fill(500)); // 40판 모두 500점
    const best = row('best', Array(10).fill(600)); // 10판 모두 600점
    const r = computePlayerRanking([many, best]);
    expect(r.rows[0].userId).toBe('best');
    expect(r.rows[1].score).toBe(500 * PLAYER_TOP_ROUNDS);
    expect(r.rows[1].counted).toBe(PLAYER_TOP_ROUNDS);
    expect(r.rows[1].rounds).toBe(40);
  });
  it('못한 판은 버려진다: 낮은 점수를 더 해도 점수가 줄지 않는다', () => {
    const a = computePlayerRanking([row('a', [900, 800, 700])]).rows[0].score;
    const b = computePlayerRanking([row('a', [900, 800, 700, 100, 50, 0])]).rows[0].score;
    expect(b).toBe(a + 150);
    const c = computePlayerRanking([row('a', [...Array(10).fill(900), 100, 50])]).rows[0].score;
    expect(c).toBe(9000);
  });
  it('동점이면 정확도 → 반영 판 수 → userId 순으로 결정된다', () => {
    const hi: PlayerWeekRow = { userId: 'b', nickname: 'b', teamId: null, rounds: [{ score: 800, correct: 5, attempts: 5 }] };
    const lo: PlayerWeekRow = { userId: 'a', nickname: 'a', teamId: null, rounds: [{ score: 800, correct: 4, attempts: 5 }] };
    expect(computePlayerRanking([lo, hi]).rows.map((r) => r.userId)).toEqual(['b', 'a']);
    const x = row('x', [500]);
    const y = row('y', [500]);
    expect(computePlayerRanking([y, x]).rows.map((r) => r.userId)).toEqual(['x', 'y']);
  });
  it('기록 없는 사용자는 제외, 순위는 1부터 연속', () => {
    const r = computePlayerRanking([row('none', []), row('a', [300]), row('b', [400])]);
    expect(r.total).toBe(2);
    expect(r.rows.map((x) => x.rank)).toEqual([1, 2]);
  });
  it('상위 퍼센트: 1위도 최소 1%, 꼴찌는 100%', () => {
    expect(topPercent(1, 1000)).toBe(1);
    expect(topPercent(50, 200)).toBe(25);
    expect(topPercent(200, 200)).toBe(100);
    expect(topPercent(1, 0)).toBe(100);
  });
});
