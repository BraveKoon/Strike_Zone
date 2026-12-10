import { Component, useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { actions, useStore } from '../../state/store';
import { PitchStage } from './PitchStage';
import type { StageProps } from './StageOverlay';

/** 웹: WebGL 미지원 브라우저면 2D. 네이티브: expo-gl 사용(실패 시 아래 경계가 2D로 전환). */
function webglAvailable(): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return true;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
const HAS_GL = webglAvailable();

class GLBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    if (__DEV__) console.warn('[Stage] 3D 렌더 실패 → 2D로 전환', e);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * 3D 구현(three / r3f / expo-gl)은 **쓸 때** 불러온다. import 시점 초기화가 실패하면 Metro가 오류를 삼켜
 * `play` 화면 전체가 `undefined`가 되므로, 실패하면 2D로 대체한다.
 */
let stage3d: typeof import('./PitchStage3D').PitchStage3D | null | undefined;
function loadStage3D() {
  if (stage3d === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      stage3d = (require('./PitchStage3D') as typeof import('./PitchStage3D')).PitchStage3D;
    } catch (e) {
      (globalThis as unknown as { __stage3dError?: string }).__stage3dError = String(e);
      stage3d = null;
    }
  }
  return stage3d;
}

/** 판정 스테이지 진입점: 설정(3D 연출)과 기기 지원 여부에 따라 3D/2D 선택. 두 구현은 같은 props·같은 판정 데이터를 쓴다. */
export function Stage(props: StageProps) {
  const use3d = useStore((s) => s.settings.render3d);
  const enabled = use3d && HAS_GL;
  const [armed, setArmed] = useState(false);

  // 크래시 가드: 3D를 만들기 전에 '시도 중' 표시를 저장해 둔다(저장 완료 후에 3D 시작).
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    actions.armGl3dProbe().then(() => alive && setArmed(true));
    return () => {
      alive = false;
    };
  }, [enabled]);

  const Stage3D = enabled ? loadStage3D() : null;
  if (!enabled || !Stage3D) return <PitchStage {...props} />;
  if (!armed) return <View style={{ flex: 1, borderRadius: 24, minHeight: 260, backgroundColor: '#04070C' }} />;
  return (
    <GLBoundary fallback={<PitchStage {...props} />}>
      <Stage3D {...props} onGlReady={actions.clearGl3dProbe} />
    </GLBoundary>
  );
}
