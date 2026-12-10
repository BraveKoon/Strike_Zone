import '../../services/polyfills'; // three가 불러와지기 전에 반드시 적용
import { Component, useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { reportCrash } from '../../services/crashReporter';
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
    // 조용히 2D로 넘어가면 원인을 알 수 없다 → 치명적이지 않은 오류로 기록해 오류 화면에 남긴다
    reportCrash(e, false, 'render');
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * 3D 구현(three / r3f / expo-gl)은 **쓸 때** 불러온다. import 시점 초기화가 실패하면 Metro가 오류를 삼켜
 * `play` 화면 전체가 `undefined`가 되므로, 실패하면 2D로 대체한다.
 * 단, 실패 원인은 반드시 오류 화면에 남긴다(0.2.6~0.3.0은 조용히 2D로 넘어가 폰에서 3D가 한 번도 안 보였다).
 */
type Stage3DComponent = typeof import('./PitchStage3D').PitchStage3D;
let stage3d: Stage3DComponent | null | undefined;
let loadError: unknown;
function loadStage3D(): Stage3DComponent | null {
  if (stage3d === undefined) {
    try {
      // 테스트 훅: 3D 모듈 불러오기 실패 경로를 웹 E2E에서 검증
      if ((globalThis as unknown as { __strzoneForce3dLoadError?: boolean }).__strzoneForce3dLoadError) throw new Error('강제 3D 불러오기 오류(테스트)');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      stage3d = (require('./PitchStage3D') as typeof import('./PitchStage3D')).PitchStage3D;
    } catch (e) {
      loadError = e;
      stage3d = null;
    }
  }
  return stage3d;
}

/** 판정 스테이지 진입점: 설정(3D 연출)과 기기 지원 여부에 따라 3D/2D 선택. 두 구현은 같은 props·같은 판정 데이터를 쓴다. */
export function Stage(props: StageProps) {
  const hydrated = useStore((s) => s.hydrated);
  const use3d = useStore((s) => s.settings.render3d);
  const [ready, setReady] = useState<'pending' | 'ok' | 'fail'>(stage3d === undefined ? 'pending' : stage3d ? 'ok' : 'fail');
  const [armed, setArmed] = useState(false);
  const enabled = use3d && HAS_GL;

  // 저장된 설정을 읽은 뒤에만 시도한다. 불러오기 실패는 오류 화면에 원인을 남기고 2D로 대체(실패한 채로는 크래시 가드를 켜지 않는다).
  useEffect(() => {
    if (!hydrated || !enabled || ready !== 'pending') return;
    const c = loadStage3D();
    if (c) setReady('ok');
    else {
      setReady('fail');
      reportCrash(loadError, false, 'global');
    }
  }, [hydrated, enabled, ready]);

  // 크래시 가드: 3D를 만들기 전에 '시도 중' 표시를 저장해 둔다(저장 완료 후에 3D 시작).
  const canTry3d = hydrated && enabled && ready === 'ok';
  useEffect(() => {
    if (!canTry3d) return;
    let alive = true;
    actions.armGl3dProbe().then(() => alive && setArmed(true));
    return () => {
      alive = false;
    };
  }, [canTry3d]);

  if (!hydrated || (enabled && ready === 'pending')) return <View style={{ flex: 1, borderRadius: 16, minHeight: 260, backgroundColor: '#CFE3F2' }} />;
  const Stage3D = canTry3d ? stage3d : null;
  if (!Stage3D) return <PitchStage {...props} />;
  if (!armed) return <View style={{ flex: 1, borderRadius: 16, minHeight: 260, backgroundColor: '#CFE3F2' }} />;
  return (
    <GLBoundary fallback={<PitchStage {...props} />}>
      <Stage3D {...props} onGlReady={actions.clearGl3dProbe} />
    </GLBoundary>
  );
}
