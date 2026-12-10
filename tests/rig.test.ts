import { describe, expect, it } from 'vitest';
import { batterRig, FOREARM_FT, pitcherRig, SHIN_FT, THIGH_FT, twoBoneIK, UPPER_ARM_FT } from '../src/core/rig';
import { buildDailyControversies, buildQuickRound } from '../src/core/pitchGen';
import { RELEASE_DIST_FT } from '../src/core/trajectory3d';

const dist = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('twoBoneIK', () => {
  it('닿는 거리면 끝점이 target과 일치하고 뼈 길이가 유지된다', () => {
    const r = { x: 0, y: 5, z: 0 };
    const t = { x: 0.4, y: 6.5, z: 1.2 };
    const { joint, end } = twoBoneIK(r, t, 1.1, 1.15, { x: 0, y: 1, z: 0 });
    expect(dist(end, t)).toBeLessThan(1e-9);
    expect(dist(r, joint)).toBeCloseTo(1.1, 9);
    expect(dist(joint, end)).toBeCloseTo(1.15, 9);
  });
  it('너무 멀면 팔을 쭉 펴서 target 방향으로 최대한 뻗는다(뼈 길이 유지)', () => {
    const { joint, end } = twoBoneIK({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 10 }, 1, 1, { x: 1, y: 0, z: 0 });
    expect(dist({ x: 0, y: 0, z: 0 }, joint)).toBeCloseTo(1, 6);
    expect(dist(joint, end)).toBeCloseTo(1, 6);
    expect(end.z).toBeGreaterThan(1.99);
  });
  it('pole이 방향과 평행해도 NaN이 나지 않는다', () => {
    const { joint } = twoBoneIK({ x: 0, y: 0, z: 0 }, { x: 0, y: 1.5, z: 0 }, 1, 1, { x: 0, y: 1, z: 0 });
    expect(Number.isFinite(joint.x + joint.y + joint.z)).toBe(true);
  });
});

describe('pitcherRig', () => {
  const cases = [
    [-22, 74], // 우완 오버핸드(릴리스 x −1.8ft, 높이 6.2ft)
    [25, 70], // 좌완
    [-40, 60], // 스리쿼터 낮은 릴리스
    [0, 76],
  ];
  it.each(cases)('릴리스 지점(%d, %d in)에 손이 정확히 닿고 뼈 길이가 유지된다', (rx, rz) => {
    const r = pitcherRig(rx, rz);
    expect(dist(r.throwArm.end, { x: rx / 12, y: rz / 12, z: -RELEASE_DIST_FT })).toBeLessThan(1e-6);
    expect(dist(r.throwArm.root, r.throwArm.joint)).toBeCloseTo(UPPER_ARM_FT, 6);
    expect(dist(r.throwArm.joint, r.throwArm.end)).toBeCloseTo(FOREARM_FT, 6);
    for (const leg of [r.strideLeg, r.driveLeg]) {
      expect(dist(leg.root, leg.joint)).toBeCloseTo(THIGH_FT, 6);
      expect(dist(leg.joint, leg.end)).toBeCloseTo(SHIN_FT, 6);
    }
  });
  it('던지는 팔 쪽(side)이 releaseX 부호를 따른다', () => {
    expect(pitcherRig(-20, 72).side).toBe(-1);
    expect(pitcherRig(20, 72).side).toBe(1);
  });
  it('머리·발이 지면 아래로 내려가지 않는다', () => {
    for (const [rx, rz] of cases) {
      const r = pitcherRig(rx, rz);
      expect(r.head.y).toBeGreaterThan(4);
      expect(r.strideLeg.end.y).toBeGreaterThanOrEqual(0.6);
      expect(r.driveLeg.end.y).toBeGreaterThanOrEqual(0.6);
    }
  });
});

describe('batterRig', () => {
  it.each([165, 178, 195])('키 %dcm: 두 손이 그립에 닿고 발이 지면에 닿는다', (cm) => {
    const r = batterRig(cm);
    expect(dist(r.frontArm.end, r.grip)).toBeLessThan(0.2);
    expect(dist(r.rearArm.end, r.grip)).toBeLessThan(0.2);
    expect(r.frontLeg.end.y).toBeCloseTo(0, 6);
    expect(r.rearLeg.end.y).toBeCloseTo(0, 6);
    expect(r.head.y).toBeGreaterThan(r.neck.y);
    expect(r.batTip.y).toBeGreaterThan(r.grip.y);
  });
  it('키에 비례해 커진다', () => {
    expect(batterRig(190).head.y).toBeGreaterThan(batterRig(165).head.y);
  });
});

describe('실제 생성되는 투구 전체', () => {
  const pitches = [...Array.from({ length: 60 }, (_, i) => buildQuickRound('rig' + i)).flat(), ...buildDailyControversies('2027-03-27')];
  it('모든 투구에서 투수 손이 릴리스 지점에 닿고 모든 좌표가 유한하다', () => {
    for (const p of pitches) {
      const r = pitcherRig(p.releaseX, p.releaseZ);
      expect(dist(r.throwArm.end, { x: p.releaseX / 12, y: p.releaseZ / 12, z: -RELEASE_DIST_FT })).toBeLessThan(1e-6);
      for (const j of [r.hips, r.neck, r.head, r.throwArm.joint, r.gloveArm.joint, r.strideLeg.joint, r.driveLeg.joint, r.strideLeg.end, r.driveLeg.end]) {
        expect(Number.isFinite(j.x + j.y + j.z)).toBe(true);
      }
      expect(r.strideLeg.end.y).toBeGreaterThanOrEqual(0.6);
      const b = batterRig(p.batterHeightCm);
      expect(Number.isFinite(b.batTip.x + b.batTip.y + b.batTip.z)).toBe(true);
    }
  });
  it('릴리스 범위 확인(참고): 팔이 최대로 뻗지 않고 굽어 있다', () => {
    for (const p of pitches) {
      const r = pitcherRig(p.releaseX, p.releaseZ);
      expect(dist(r.throwArm.root, r.throwArm.end)).toBeLessThan(UPPER_ARM_FT + FOREARM_FT);
    }
  });
});
