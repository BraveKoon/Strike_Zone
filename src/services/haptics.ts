import type * as HapticsType from 'expo-haptics';
import { getState } from '../state/store';

const on = () => getState().settings.haptics;
const safe = (p: Promise<void>) => p.catch(() => {});

/** 네이티브 모듈은 처음 쓸 때 불러온다(import 시점 초기화 실패가 앱 시작을 막지 않도록). 실패하면 진동만 꺼진다. */
type HapticsModule = typeof HapticsType;
let cached: HapticsModule | null | undefined;
const H = (): HapticsModule => {
  if (cached === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cached = require('expo-haptics') as HapticsModule;
    } catch {
      cached = null;
    }
  }
  return (
    cached ??
    ({
      selectionAsync: async () => {},
      impactAsync: async () => {},
      notificationAsync: async () => {},
      ImpactFeedbackStyle: { Light: 'light', Heavy: 'heavy' },
      NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
    } as unknown as HapticsModule)
  );
};

/** 햅틱 가이드: 탭=selection, 정답=Success, 오답=Warning(Error는 과해서 사용 안 함), 마일스톤=Heavy impact */
export const haptic = {
  tap: () => on() && safe(H().selectionAsync()),
  press: () => on() && safe(H().impactAsync(H().ImpactFeedbackStyle.Light)),
  correct: () => on() && safe(H().notificationAsync(H().NotificationFeedbackType.Success)),
  wrong: () => on() && safe(H().notificationAsync(H().NotificationFeedbackType.Warning)),
  milestone: () => on() && safe(H().impactAsync(H().ImpactFeedbackStyle.Heavy)),
};
