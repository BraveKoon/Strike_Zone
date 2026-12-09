import AsyncStorage from '@react-native-async-storage/async-storage';
import { actions, getState } from '../state/store';

/**
 * 치명적 JS 오류를 "앱 종료" 대신 "화면에 오류 내용 표시"로 바꾸는 안전망.
 *  - RN 기본 핸들러는 처리되지 않은 JS 오류를 네이티브에 치명적 오류로 보고해 앱을 강제 종료(SIGABRT)시킨다.
 *    TestFlight 크래시 로그에는 이 오류 메시지가 남지 않아 원인을 알 수 없었다.
 *  - 여기서 전역 핸들러를 교체해 오류를 저장·표시한다(src/ui/CrashOverlay.tsx).
 *  - 3D 시도 중(gl3dProbe)에 난 오류면 즉시 2D로 전환해 앱을 계속 쓸 수 있게 한다.
 * 이 모듈은 가장 먼저 import되어야 한다(src/app/_layout.tsx 첫 줄).
 */
export interface CrashInfo {
  message: string;
  name: string;
  stack: string;
  fatal: boolean;
  where: 'global' | 'render' | 'previous';
  at: number;
}

const KEY = 'strzone:lastcrash';
let current: CrashInfo | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

let epoch = 0;
export const getCrash = () => current;
/** 오류 화면을 닫을 때마다 증가 → 화면 트리를 다시 만들어 재시도하는 키로 사용 */
export const getCrashEpoch = () => epoch;
export function subscribeCrash(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
export function dismissCrash() {
  current = null;
  epoch += 1;
  AsyncStorage.removeItem(KEY).catch(() => {});
  emit();
}

export function reportCrash(error: unknown, fatal: boolean, where: CrashInfo['where'] = 'global') {
  const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : safeStringify(error));
  current = {
    message: String(e.message ?? e),
    name: String(e.name ?? 'Error'),
    stack: String(e.stack ?? '').split('\n').slice(0, 24).join('\n'),
    fatal,
    where,
    at: Date.now(),
  };
  AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {});
  // 3D 시작 직후의 치명 오류 → 3D가 원인일 가능성이 높으므로 바로 2D로 전환
  try {
    if (fatal && getState().gl3dProbe) {
      actions.updateSettings({ render3d: false });
      actions.markRender3dAutoOff();
      actions.clearGl3dProbe();
    }
  } catch {
    /* 오류 처리 중 오류는 무시 */
  }
  emit();
}

/** 지난 실행에서 저장된 오류가 있으면 표시(앱이 이후에 죽었더라도 원인을 볼 수 있게) */
export async function loadPreviousCrash() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw && !current) {
      current = { ...(JSON.parse(raw) as CrashInfo), where: 'previous' };
      emit();
    }
  } catch {
    /* ignore */
  }
}

function safeStringify(v: unknown) {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export function installCrashHandler() {
  const EU = (globalThis as unknown as { ErrorUtils?: { setGlobalHandler?: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
  if (!EU?.setGlobalHandler) return;
  EU.setGlobalHandler((error, isFatal) => reportCrash(error, !!isFatal, 'global'));
}
installCrashHandler();
// 진단/테스트용(웹 E2E에서 오버레이 확인)
(globalThis as unknown as { __strzoneReportCrash?: typeof reportCrash }).__strzoneReportCrash = reportCrash;
