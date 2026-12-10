import { MOUND_Z, RELEASE_DIST_FT, type Vec3 } from './trajectory3d';

/**
 * 3D 인물(투수·타자)의 관절 위치 계산 — 순수 함수(렌더링 없음)라 테스트할 수 있다. 단위 ft, 좌표계는 trajectory3d와 같다.
 *  - 투수: 손이 항상 실제 릴리스 지점(releaseX/Z, z=-54ft)과 정확히 일치하도록 어깨·몸통·다리를 역산한다.
 *  - 타자: 키(cm)에 비례한 비율로 자세를 만들고, 타석 기준 로컬 좌표(원점=타자 발밑 중심)로 돌려준다.
 */
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mul = (a: Vec3, k: number): Vec3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
const norm = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return mul(a, 1 / l);
};
const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/**
 * 2본 IK(어깨-팔꿈치-손, 엉덩이-무릎-발). root에서 target까지 닿도록 관절(joint)을 구한다.
 * pole은 관절이 향할 방향 힌트. 닿지 못하면(너무 멀면) 팔/다리를 쭉 펴서 target 방향으로 최대한 뻗는다(end는 실제 끝점).
 */
export function twoBoneIK(root: Vec3, target: Vec3, l1: number, l2: number, pole: Vec3): { joint: Vec3; end: Vec3 } {
  const d = sub(target, root);
  const maxD = l1 + l2 - 1e-6;
  const minD = Math.abs(l1 - l2) + 1e-6;
  const dist = Math.min(maxD, Math.max(minD, len(d)));
  const dir = norm(d);
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let q = sub(pole, mul(dir, dot(pole, dir)));
  if (len(q) < 1e-6) q = sub(v(0, 1, 0), mul(dir, dir.y)); // pole이 방향과 평행이면 임의의 수직 방향
  if (len(q) < 1e-6) q = v(1, 0, 0);
  const joint = add(add(root, mul(dir, a)), mul(norm(q), h));
  return { joint, end: add(root, mul(dir, dist)) };
}

export const UPPER_ARM_FT = 1.1;
export const FOREARM_FT = 1.15;
export const THIGH_FT = 1.5;
export const SHIN_FT = 1.5;
/** 마운드 윗면 높이(ft) — PitchStage의 마운드와 같은 값 */
export const MOUND_TOP_FT = 0.7;

export interface Limb {
  root: Vec3;
  joint: Vec3;
  end: Vec3;
}

export interface PitcherRig {
  /** +1: 던지는 손이 포수 기준 오른쪽(x>0), −1: 왼쪽 */
  side: 1 | -1;
  hand: Vec3;
  hips: Vec3;
  neck: Vec3;
  head: Vec3;
  throwArm: Limb;
  gloveArm: Limb;
  strideLeg: Limb;
  driveLeg: Limb;
}

/** 릴리스 지점(인치)으로 릴리스 순간의 투구 자세를 만든다. throwArm.end === hand(릴리스 지점) */
export function pitcherRig(releaseXIn: number, releaseZIn: number): PitcherRig {
  const side: 1 | -1 = releaseXIn >= 0 ? 1 : -1;
  const hand = v(releaseXIn / 12, releaseZIn / 12, -RELEASE_DIST_FT);
  // 어깨는 손 뒤·아래: 팔이 살짝 굽은 길이(약 2.1ft)가 되도록 잡아 항상 닿게 한다
  const shoulder = v(hand.x * 0.9, hand.y - 0.72, hand.z - 1.95);
  const neck = sub(shoulder, v(side * 0.72, 0, 0));
  const glovShoulder = sub(neck, v(side * 0.72, 0, 0));
  const hipY = Math.min(neck.y - 1.85, MOUND_TOP_FT + 2.75);
  const hips = v(neck.x, hipY, neck.z - 0.55);
  const head = add(neck, v(0, 0.58, 0.14));

  const throwIk = twoBoneIK(shoulder, hand, UPPER_ARM_FT, FOREARM_FT, v(side * 0.25, 1, 0.3));
  const gloveTarget = add(neck, v(-side * 0.1, -0.7, 0.95));
  const gloveIk = twoBoneIK(glovShoulder, gloveTarget, UPPER_ARM_FT, FOREARM_FT, v(0, -1, 0.2));

  const hipStride = sub(hips, v(side * 0.32, 0, 0));
  const hipDrive = add(hips, v(side * 0.32, 0, 0));
  const strideFoot = v(hips.x - side * 0.5, MOUND_TOP_FT, Math.min(hips.z + 1.9, MOUND_Z + 6.6));
  const driveFoot = v(hips.x + side * 0.35, MOUND_TOP_FT + 0.55, hips.z - 1.6);
  const strideIk = twoBoneIK(hipStride, strideFoot, THIGH_FT, SHIN_FT, v(0, 0.2, 1));
  const driveIk = twoBoneIK(hipDrive, driveFoot, THIGH_FT, SHIN_FT, v(0, -0.3, 1));

  return {
    side,
    hand,
    hips,
    neck,
    head,
    throwArm: { root: shoulder, joint: throwIk.joint, end: throwIk.end },
    gloveArm: { root: glovShoulder, joint: gloveIk.joint, end: gloveIk.end },
    strideLeg: { root: hipStride, joint: strideIk.joint, end: strideIk.end },
    driveLeg: { root: hipDrive, joint: driveIk.joint, end: driveIk.end },
  };
}

export interface BatterRig {
  /** 키(ft) */
  H: number;
  hips: Vec3;
  neck: Vec3;
  head: Vec3;
  frontLeg: Limb;
  rearLeg: Limb;
  frontArm: Limb;
  rearArm: Limb;
  grip: Vec3;
  batKnob: Vec3;
  batTip: Vec3;
}

/** 우타자 기준 타석 자세(가슴이 홈플레이트 쪽 +x, 앞(투수) 쪽이 −z). 로컬 좌표: 원점=발밑 중심. */
export function batterRig(heightCm: number): BatterRig {
  const H = heightCm / 30.48;
  const hipY = 0.53 * H;
  const hips = v(0.05, hipY, 0);
  const neck = v(0.2, 0.83 * H, 0);
  const head = v(0.3, 0.935 * H, -0.08);
  const shY = 0.8 * H;
  const frontSh = v(0.2, shY, -0.66);
  const rearSh = v(0.2, shY, 0.66);
  const leg = 0.29 * H;
  const frontLeg = twoBoneIK(v(0.05, hipY, -0.34), v(0.12, 0, -0.95), leg, leg, v(1, 0, 0));
  const rearLeg = twoBoneIK(v(0.05, hipY, 0.34), v(0, 0, 0.95), leg, leg, v(1, 0, 0));
  const grip = v(0.62, shY + 0.32, 0.5);
  const frontArm = twoBoneIK(frontSh, add(grip, v(0, -0.02, -0.12)), UPPER_ARM_FT, FOREARM_FT, v(0.25, -1, -0.2));
  const rearArm = twoBoneIK(rearSh, add(grip, v(0, 0.02, 0.1)), UPPER_ARM_FT, FOREARM_FT, v(0.25, -1, 0.2));
  const d = norm(v(0.12, 0.92, 0.38));
  return {
    H,
    hips,
    neck,
    head,
    frontLeg: { root: v(0.05, hipY, -0.34), joint: frontLeg.joint, end: frontLeg.end },
    rearLeg: { root: v(0.05, hipY, 0.34), joint: rearLeg.joint, end: rearLeg.end },
    frontArm: { root: frontSh, joint: frontArm.joint, end: frontArm.end },
    rearArm: { root: rearSh, joint: rearArm.joint, end: rearArm.end },
    grip,
    batKnob: sub(grip, mul(d, 0.35)),
    batTip: add(grip, mul(d, 2.55)),
  };
}
