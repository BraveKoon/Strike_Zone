import '../services/polyfills'; // RN에 없는 Node API 보정(three 등이 불러오는 즉시 사용) — crashReporter보다도 먼저
import '../services/crashReporter'; // 반드시 가장 먼저: 치명 오류를 앱 종료 대신 화면 표시로 바꾼다
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BG } from '../core/teams';
import { track } from '../services/analytics';
import { syncNotifications } from '../services/notifications';
import { getState, hydrate, useStore } from '../state/store';
import { getCrashEpoch, subscribeCrash } from '../services/crashReporter';
import { CrashBoundary, CrashOverlay, RenderCrashProbe } from '../ui/CrashOverlay';

/**
 * 오류 화면(CrashOverlay)은 경계(CrashBoundary) **바깥**에 둔다.
 * 안쪽에 두면 렌더 오류로 경계가 작동할 때 오버레이까지 함께 사라져 빈 화면만 남는다(0.2.4 버그).
 * 오류 화면을 닫으면 epoch가 바뀌어 경계 안쪽 트리를 새로 만들어 재시도한다.
 */
export default function RootLayout() {
  const epoch = useSyncExternalStore(subscribeCrash, getCrashEpoch, getCrashEpoch);
  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <CrashBoundary key={epoch}>
        <RootLayoutInner />
        <RenderCrashProbe />
      </CrashBoundary>
      <CrashOverlay />
    </View>
  );
}

function RootLayoutInner() {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useStore((s) => s.hydrated);
  const notify = useStore((s) => s.settings.notify);
  const streak = useStore((s) => s.streak);
  const redirected = useRef(false);

  useEffect(() => {
    hydrate();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    track('app_open', { hasTeam: !!getState().teamId, rounds: getState().rounds.length });
    // 가입 없이 첫 판: 첫 실행이 홈(/)으로 열렸을 때만 바로 퀴즈로.
    // 초대 링크(/l/CODE) 등 딥링크로 처음 열린 경우는 그 화면을 유지한다.
    if (!redirected.current && getState().rounds.length === 0 && pathname === '/') {
      redirected.current = true;
      router.replace({ pathname: '/play', params: { first: '1' } });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, router]);

  // 알림 예약은 설정/스트릭이 바뀔 때마다 재계산 (로컬 예약)
  useEffect(() => {
    if (hydrated) syncNotifications({ enabled: notify, streak });
  }, [hydrated, notify, streak]);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: BG }, animation: 'fade', animationDuration: 200 }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="play" options={{ gestureEnabled: false, animation: 'slide_from_bottom', animationDuration: 250 }} />
        <Stack.Screen name="result" options={{ gestureEnabled: false }} />
        <Stack.Screen name="team" options={{ presentation: 'modal', animation: 'slide_from_bottom', animationDuration: 250 }} />
        <Stack.Screen name="share" options={{ presentation: 'modal', animation: 'slide_from_bottom', animationDuration: 250 }} />
      </Stack>
    </SafeAreaProvider>
  );
}
