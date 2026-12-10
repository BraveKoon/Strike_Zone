import { getStorageError, storage as AsyncStorage } from './storage';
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
/**
 * 오류는 **처음 난 것이 원인**이다. Metro는 모듈 초기화 중 난 오류를 전역 핸들러로 보고만 하고 `undefined`를 돌려주므로,
 * 뒤이어 "Cannot read property ... of undefined" 같은 2차 오류가 난다(0.2.5에서 실제로 발생).
 * 그래서 가장 먼저 난 오류를 주 오류로 유지하고, 이후 오류는 `later`에 덧붙여 함께 보여준다.
 */
let current: CrashInfo | null = null;
let later: CrashInfo[] = [];
const MAX_LATER = 4;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

let epoch = 0;
export const getCrash = () => current;
export const getLaterCrashes = () => later;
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
  later = [];
  epoch += 1;
  AsyncStorage.removeItem(KEY).catch(() => {});
  emit();
}

export function reportCrash(error: unknown, fatal: boolean, where: CrashInfo['where'] = 'global') {
  const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : safeStringify(error));
  const info: CrashInfo = {
    message: String(e.message ?? e),
    name: String(e.name ?? 'Error'),
    stack: String(e.stack ?? '').split('\n').slice(0, 24).join('\n'),
    fatal,
    where,
    at: Date.now(),
  };
  if (!current || current.where === 'previous') {
    current = info;
    later = [];
  } else if (later.length < MAX_LATER) {
    later = [...later, info];
  }
  AsyncStorage.setItem(KEY, JSON.stringify({ first: current, later })).catch(() => {});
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
  // 저장소(AsyncStorage) 불러오기가 실패했다면 앱은 메모리 저장소로 계속 동작하지만, 원인은 화면에 남긴다.
  const storageError = getStorageError();
  if (storageError) reportCrash(new Error(storageError), false, 'global');
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw && !current) {
      const saved = JSON.parse(raw) as { first?: CrashInfo; later?: CrashInfo[] } & Partial<CrashInfo>;
      const first = saved.first ?? (saved.message ? (saved as CrashInfo) : null);
      if (first) {
        current = { ...first, where: 'previous' };
        later = (saved.later ?? []).slice(0, MAX_LATER);
        emit();
      }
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
