import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { MOUND_Z } from '../../core/trajectory3d';

/**
 * 3D 구장. 좌표계는 trajectory3d와 같다(홈플레이트 앞면 z=0, 투수 쪽이 −z, 1루 쪽이 +x).
 * 층(y)을 미세하게 띄워 겹침(z-fighting)을 피한다: 잔디 < 줄무늬 < 내야 흙 < 내야 잔디 < 베이스라인 < 홈 흙.
 */
const GRASS = '#3E8E4A';
const GRASS_LIGHT = '#48A055';
const GRASS_INFIELD = '#43984F';
const DIRT = '#C28A5C';
const DIRT_DARK = '#A8744A';
const LINE = '#FFFFFF';
const FT_90 = 90;
const D = FT_90 / Math.SQRT2; // 홈→1루 방향 성분(63.64ft)

export function Ballpark({ accent }: { accent: string }) {
  const plate = useMemo(() => {
    const s = new THREE.Shape();
    const i = 1 / 12;
    // shape y → world −z (아래 rotation). 앞면(z=0) → 뒤 꼭짓점(z=+17in)
    s.moveTo(-8.5 * i, 0);
    s.lineTo(8.5 * i, 0);
    s.lineTo(8.5 * i, -8.5 * i);
    s.lineTo(0, -17 * i);
    s.lineTo(-8.5 * i, -8.5 * i);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  }, []);
  const boxes = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pts: number[] = [];
    const rect = (x0: number, z0: number, x1: number, z1: number) => {
      const y = 0.02;
      const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      for (let k = 0; k < 4; k++) {
        const a = c[k];
        const b = c[(k + 1) % 4];
        pts.push(a[0], y, a[1], b[0], y, b[1]);
      }
    };
    const inner = 14.5 / 12;
    rect(-inner - 4, -2.3, -inner, 3.7); // 타석(4ft×6ft)
    rect(inner, -2.3, inner + 4, 3.7);
    rect(-1.75, 3.7, 1.75, 11.7); // 포수석
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  const foul = useMemo(() => {
    // 파울라인: 홈플레이트 뒤 꼭짓점에서 1·3루 방향 45°
    const g = new THREE.BufferGeometry();
    const L = 330 / Math.SQRT2;
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.02, 17 / 12, -L, 0.02, -L, 0, 0.02, 17 / 12, L, 0.02, -L], 3));
    return g;
  }, []);
  /** 관중석 조명(작은 점들): 외야 벽 뒤 두 단 */
  const crowd = useMemo(() => {
    const n = 900;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const palette = ['#E0A93B', '#5F82BE', '#F1EEE6', '#C65A50', '#4F9DB3', '#8A6FB0'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      const tier = i % 2;
      pos[i * 3] = (rnd() - 0.5) * 1000;
      pos[i * 3 + 1] = 34 + tier * 16 + rnd() * 12;
      pos[i * 3 + 2] = -405 - tier * 22 - rnd() * 12;
      const c = palette[Math.floor(rnd() * palette.length)];
      col[i * 3] = c.r * 0.85;
      col[i * 3 + 1] = c.g * 0.85;
      col[i * 3 + 2] = c.b * 0.85;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }, []);
  useEffect(
    () => () => {
      plate.dispose();
      boxes.dispose();
      foul.dispose();
      crowd.dispose();
    },
    [plate, boxes, foul, crowd],
  );

  const stripes = useMemo(() => Array.from({ length: 14 }, (_, i) => -168 + i * 24), []);
  const baseY = 0.1;

  return (
    <group>
      {/* 잔디 + 깎기 줄무늬(홈에서 외야로) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, -120]}>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial color={GRASS} roughness={1} />
      </mesh>
      {stripes.map((x, i) =>
        i % 2 ? (
          <mesh key={x} rotation-x={-Math.PI / 2} position={[x + 12, -0.004, -190]}>
            <planeGeometry args={[24, 380]} />
            <meshStandardMaterial color={GRASS_LIGHT} roughness={1} />
          </mesh>
        ) : null,
      )}
      {/* 내야 흙(마운드 중심 반경 95ft, 외야 쪽 부채꼴) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, MOUND_Z]}>
        <circleGeometry args={[95, 72, -Math.PI * 0.06, Math.PI * 1.12]} />
        <meshStandardMaterial color={DIRT} roughness={1} />
      </mesh>
      {/* 내야 잔디(다이아몬드) */}
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 4]} position={[0, 0.002, -D]}>
        <planeGeometry args={[84, 84]} />
        <meshStandardMaterial color={GRASS_INFIELD} roughness={1} />
      </mesh>
      {/* 베이스라인 흙길(홈→1루, 홈→3루) */}
      {[-Math.PI / 4, Math.PI / 4].map((ang) => (
        <group key={ang} rotation-y={ang}>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.0035, -FT_90 / 2]}>
            <planeGeometry args={[6, FT_90]} />
            <meshStandardMaterial color={DIRT} roughness={1} />
          </mesh>
        </group>
      ))}
      {/* 홈 주변 흙 원 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, 0.7]}>
        <circleGeometry args={[13, 48]} />
        <meshStandardMaterial color={DIRT} roughness={1} />
      </mesh>
      {/* 마운드 + 투수판 */}
      <mesh position={[0, 0.35, MOUND_Z]}>
        <cylinderGeometry args={[7, 9, 0.7, 40]} />
        <meshStandardMaterial color={DIRT} roughness={1} />
      </mesh>
      <mesh position={[0, 0.72, MOUND_Z]}>
        <boxGeometry args={[2, 0.06, 0.5]} />
        <meshStandardMaterial color="#F4F6F8" />
      </mesh>
      {/* 베이스 (1·2·3루) */}
      {[
        [D - 0.6, -D + 0.6, Math.PI / 4],
        [0, -2 * D, Math.PI / 4],
        [-(D - 0.6), -D + 0.6, Math.PI / 4],
      ].map(([x, z, r], i) => (
        <mesh key={i} position={[x, 0.1, z]} rotation-y={r}>
          <boxGeometry args={[1.25, 0.2, 1.25]} />
          <meshStandardMaterial color="#F4F6F8" roughness={0.6} />
        </mesh>
      ))}
      {/* 홈플레이트, 타석·포수석 선, 파울라인 */}
      <mesh geometry={plate} rotation-x={-Math.PI / 2} position={[0, 0.03, 0]}>
        <meshStandardMaterial color="#F4F6F8" roughness={0.6} />
      </mesh>
      <lineSegments geometry={boxes}>
        <lineBasicMaterial color={LINE} transparent opacity={0.8} />
      </lineSegments>
      <lineSegments geometry={foul}>
        <lineBasicMaterial color={LINE} transparent opacity={0.7} />
      </lineSegments>
      {/* 워닝트랙 + 외야 벽 + 구단 컬러 리본 전광판 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.003, -379]}>
        <planeGeometry args={[1100, 20]} />
        <meshStandardMaterial color={DIRT_DARK} roughness={1} />
      </mesh>
      <mesh position={[0, 14, -390]}>
        <boxGeometry args={[1100, 28, 2]} />
        <meshStandardMaterial color="#2E6B52" roughness={0.9} />
      </mesh>
      <mesh position={[0, 20, -388.9]}>
        <planeGeometry args={[1100, 3.2]} />
        <meshBasicMaterial color={accent} toneMapped={false} fog={false} />
      </mesh>
      {/* 관중석 */}
      <mesh position={[0, 30, -410]} rotation-x={-0.35}>
        <boxGeometry args={[1100, 36, 14]} />
        <meshStandardMaterial color="#B7BFC6" roughness={1} />
      </mesh>
      <mesh position={[0, 52, -430]} rotation-x={-0.35}>
        <boxGeometry args={[1100, 36, 14]} />
        <meshStandardMaterial color="#A5AEB7" roughness={1} />
      </mesh>
      <points geometry={crowd}>
        <pointsMaterial size={2.2} vertexColors sizeAttenuation fog={false} />
      </points>
    </group>
  );
}
