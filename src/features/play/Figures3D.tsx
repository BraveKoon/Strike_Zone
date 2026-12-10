import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { batterRig, pitcherRig, type Limb } from '../../core/rig';
import type { Vec3 } from '../../core/trajectory3d';

/**
 * 코드로 만든 로우폴리 3D 인물(투수·타자). 외부 모델 파일(.glb)을 쓰지 않으므로 라이선스·로딩 실패 위험이 없고,
 * 관절 위치는 core/rig.ts(2본 IK)가 계산한다. 투수 손은 실제 릴리스 지점에 정확히 닿는다.
 */
const UP = new THREE.Vector3(0, 1, 0);
const SKIN = '#D8A57C';
const SHOE = '#0E1217';
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** a→b로 뻗은 끝이 둥근 원기둥(팔다리·몸통·배트). ra=a쪽 반지름, rb=b쪽 반지름 */
function Bone({ a, b, ra, rb = ra, color, roughness = 0.75, scaleX = 1, scaleZ = 1 }: { a: Vec3; b: Vec3; ra: number; rb?: number; color: string; roughness?: number; scaleX?: number; scaleZ?: number }) {
  const { pos, quat, len } = useMemo(() => {
    const A = new THREE.Vector3(a.x, a.y, a.z);
    const B = new THREE.Vector3(b.x, b.y, b.z);
    const d = B.clone().sub(A);
    const l = Math.max(1e-4, d.length());
    return { pos: A.clone().add(B).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(l)), len: l };
  }, [a.x, a.y, a.z, b.x, b.y, b.z]);
  return (
    <group position={pos} quaternion={quat} scale={[scaleX, 1, scaleZ]}>
      <mesh>
        <cylinderGeometry args={[rb, ra, len, 12]} />
        <meshStandardMaterial color={color} roughness={roughness} />
      </mesh>
      <mesh position={[0, -len / 2, 0]}>
        <sphereGeometry args={[ra, 12, 8]} />
        <meshStandardMaterial color={color} roughness={roughness} />
      </mesh>
      <mesh position={[0, len / 2, 0]}>
        <sphereGeometry args={[rb, 12, 8]} />
        <meshStandardMaterial color={color} roughness={roughness} />
      </mesh>
    </group>
  );
}

function Ball({ p, r, color, roughness = 0.7, scale }: { p: Vec3; r: number; color: string; roughness?: number; scale?: [number, number, number] }) {
  return (
    <mesh position={[p.x, p.y, p.z]} scale={scale}>
      <sphereGeometry args={[r, 16, 12]} />
      <meshStandardMaterial color={color} roughness={roughness} />
    </mesh>
  );
}

/** 모자/헬멧: 반구 + 챙(bill). billDir: 챙이 향하는 방향(+z=포수 쪽, −z=투수 쪽) */
function Headgear({ head, r, color, billDir, helmet }: { head: Vec3; r: number; color: string; billDir: 1 | -1; helmet?: boolean }) {
  return (
    <group position={[head.x, head.y + r * 0.05, head.z]}>
      <mesh>
        <sphereGeometry args={[r * 1.12, 20, 12, 0, Math.PI * 2, 0, Math.PI * (helmet ? 0.62 : 0.55)]} />
        <meshStandardMaterial color={color} roughness={helmet ? 0.35 : 0.8} />
      </mesh>
      <mesh position={[0, r * 0.18, billDir * r * 1.05]} rotation={[billDir * 0.12, 0, 0]}>
        <boxGeometry args={[r * 1.7, r * 0.1, r * 1.0]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
    </group>
  );
}

/** 지면에 깔리는 부드러운 그림자(조명 그림자 없이 인물이 떠 보이지 않게) */
function ContactShadow({ x, z, y = 0.02, r }: { x: number; z: number; y?: number; r: number }) {
  return (
    <mesh position={[x, y, z]} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[r, 24]} />
      <meshBasicMaterial color="#000000" transparent opacity={0.35} depthWrite={false} />
    </mesh>
  );
}

function LimbBones({ limb, rUp, rLow, color, lowColor }: { limb: Limb; rUp: number; rLow: number; color: string; lowColor?: string }) {
  return (
    <>
      <Bone a={limb.root} b={limb.joint} ra={rUp} rb={rUp * 0.9} color={color} />
      <Bone a={limb.joint} b={limb.end} ra={rUp * 0.84} rb={rLow} color={lowColor ?? color} />
    </>
  );
}

const rel = (p: Vec3, o: Vec3) => sub(p, o);
const relLimb = (l: Limb, o: Vec3): Limb => ({ root: rel(l.root, o), joint: rel(l.joint, o), end: rel(l.end, o) });

/**
 * 투수. 릴리스 순간의 자세(손=릴리스 지점)에서 시작해 progress(0→1, 공 비행 진행률)에 따라
 * 상체가 숙여지고 던진 팔이 몸 앞쪽 아래로 휘두르는 팔로스루를 한다.
 */
export function PitcherFigure({ releaseX, releaseZ, progress, jersey, pants, cap }: { releaseX: number; releaseZ: number; progress: MutableRefObject<number>; jersey: string; pants: string; cap: string }) {
  const rig = useMemo(() => pitcherRig(releaseX, releaseZ), [releaseX, releaseZ]);
  const upper = useRef<THREE.Group>(null);
  const arm = useRef<THREE.Group>(null);
  const o = rig.hips; // 상체 회전축 = 골반
  const S = rig.throwArm.root; // 던진 팔 회전축 = 어깨
  const throwArm = useMemo(() => relLimb(rig.throwArm, S), [rig, S]);
  const gloveArm = useMemo(() => relLimb(rig.gloveArm, o), [rig, o]);
  const strideLeg = rig.strideLeg;
  const driveLeg = rig.driveLeg;

  useFrame(() => {
    const u = progress.current;
    if (upper.current) upper.current.rotation.x = 0.5 * smooth(u * 1.1);
    if (arm.current) {
      arm.current.rotation.x = 1.85 * smooth(u * 1.15);
      arm.current.rotation.z = -rig.side * 0.5 * smooth(u * 1.15);
    }
  });

  const neckRel = rel(rig.neck, o);
  const headRel = rel(rig.head, o);
  return (
    <group>
      <ContactShadow x={rig.hips.x} z={rig.hips.z + 0.4} y={0.74} r={1.9} />
      {/* 다리 */}
      <LimbBones limb={strideLeg} rUp={0.3} rLow={0.2} color={pants} />
      <LimbBones limb={driveLeg} rUp={0.3} rLow={0.2} color={pants} />
      <Ball p={strideLeg.end} r={0.22} color={SHOE} scale={[1, 0.7, 1.5]} />
      <Ball p={driveLeg.end} r={0.22} color={SHOE} scale={[1, 0.7, 1.5]} />
      {/* 상체(골반 기준 회전) */}
      <group position={[o.x, o.y, o.z]} ref={upper}>
        <Bone a={{ x: 0, y: 0, z: 0 }} b={neckRel} ra={0.52} rb={0.6} color={jersey} scaleX={1.3} scaleZ={0.85} />
        <Bone a={{ x: 0, y: 0.05, z: 0 }} b={{ x: 0, y: 0.35, z: 0 }} ra={0.54} color={pants} scaleX={1.3} scaleZ={0.88} />
        <Bone a={neckRel} b={headRel} ra={0.17} color={SKIN} />
        <Ball p={headRel} r={0.38} color={SKIN} roughness={0.6} />
        <Headgear head={headRel} r={0.38} color={cap} billDir={1} />
        {/* 글러브 팔 */}
        <LimbBones limb={gloveArm} rUp={0.2} rLow={0.16} color={jersey} lowColor={SKIN} />
        <Ball p={gloveArm.end} r={0.3} color="#7A4A22" roughness={0.9} scale={[1, 1, 0.7]} />
        {/* 던진 팔(어깨 기준 회전) */}
        <group position={[S.x - o.x, S.y - o.y, S.z - o.z]} ref={arm}>
          <LimbBones limb={throwArm} rUp={0.2} rLow={0.16} color={jersey} lowColor={SKIN} />
          <Ball p={throwArm.end} r={0.15} color={SKIN} />
        </group>
      </group>
    </group>
  );
}

/** 타자(우타석). 키(cm)에 비례. 헬멧·배트를 든 타석 자세. 로컬 좌표 원점이 발밑 중심 */
export function BatterFigure({ heightCm, jersey, pants, helmet }: { heightCm: number; jersey: string; pants: string; helmet: string }) {
  const r = useMemo(() => batterRig(heightCm), [heightCm]);
  const hipC = { x: r.hips.x, y: r.hips.y, z: 0 };
  return (
    <group>
      <ContactShadow x={0.1} z={0} r={1.7} />
      <LimbBones limb={r.frontLeg} rUp={0.3} rLow={0.2} color={pants} />
      <LimbBones limb={r.rearLeg} rUp={0.3} rLow={0.2} color={pants} />
      <Ball p={r.frontLeg.end} r={0.22} color={SHOE} scale={[1.5, 0.7, 1]} />
      <Ball p={r.rearLeg.end} r={0.22} color={SHOE} scale={[1.5, 0.7, 1]} />
      {/* 몸통: 가슴은 홈플레이트 쪽(+x). 어깨 폭은 z축 */}
      <Bone a={hipC} b={r.neck} ra={0.55} rb={0.62} color={jersey} scaleX={0.85} scaleZ={1.3} />
      <Bone a={{ x: hipC.x, y: hipC.y - 0.1, z: 0 }} b={{ x: hipC.x, y: hipC.y + 0.3, z: 0 }} ra={0.58} color={pants} scaleX={0.88} scaleZ={1.3} />
      <Bone a={r.neck} b={r.head} ra={0.17} color={SKIN} />
      <Ball p={r.head} r={0.38} color={SKIN} roughness={0.6} />
      <Headgear head={r.head} r={0.38} color={helmet} billDir={-1} helmet />
      {/* 팔 + 배트 */}
      <LimbBones limb={r.frontArm} rUp={0.2} rLow={0.16} color={jersey} lowColor={SKIN} />
      <LimbBones limb={r.rearArm} rUp={0.2} rLow={0.16} color={jersey} lowColor={SKIN} />
      <Ball p={r.grip} r={0.24} color="#1B1F26" roughness={0.9} />
      <Bone a={r.batKnob} b={r.batTip} ra={0.06} rb={0.13} color="#C9A06A" roughness={0.5} />
    </group>
  );
}
