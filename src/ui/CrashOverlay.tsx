import { storage as AsyncStorage } from '../services/storage';
import Constants from 'expo-constants';
import { Component, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { dismissCrash, getCrash, getLaterCrashes, loadPreviousCrash, reportCrash, subscribeCrash } from '../services/crashReporter';

const BG = '#0B0F14';
const TEXT = '#F4F6F8';
const MUTED = '#A9B4C0';
const ACCENT = '#F2B705';

/** React 렌더 중 난 오류도 종료 대신 오버레이로 */
export class CrashBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    reportCrash(error, true, 'render');
  }
  render() {
    return this.state.failed ? <View style={{ flex: 1, backgroundColor: BG }} /> : this.props.children;
  }
}

/** 테스트 훅: globalThis.__strzoneForceRenderCrash가 참이면 렌더 중 오류를 일으킨다(웹 E2E에서 렌더 오류 경로 검증용) */
export function RenderCrashProbe() {
  if ((globalThis as unknown as { __strzoneForceRenderCrash?: boolean }).__strzoneForceRenderCrash) {
    throw new Error('강제 렌더 오류(테스트)');
  }
  return null;
}

export function CrashOverlay() {
  const crash = useSyncExternalStore(subscribeCrash, getCrash, getCrash);
  const later = useSyncExternalStore(subscribeCrash, getLaterCrashes, getLaterCrashes);
  useEffect(() => {
    loadPreviousCrash();
  }, []);
  if (!crash) return null;

  const version = Constants.expoConfig?.version ?? '?';
  const fmt = (c: typeof crash, i: number) =>
    [`[${i + 1}] ${c.where}${c.fatal ? ' (fatal)' : ''} · ${new Date(c.at).toISOString()}`, `${c.name}: ${c.message}`, '', c.stack].join('\n');
  const report = [`스트존 ${version} / ${Platform.OS} ${String(Platform.Version)}`, ...[crash, ...later].map(fmt)].join('\n\n');

  return (
    <View style={styles.wrap} accessibilityViewIsModal>
      <Text style={styles.title} accessibilityRole="header">
        문제가 발생했어요
      </Text>
      <Text style={styles.sub}>
        {crash.where === 'previous' ? '지난 실행에서 저장된 오류예요.' : '앱이 종료되지 않도록 오류를 붙잡았어요.'} 아래 내용을 개발자에게 보내 주세요.
      </Text>
      <ScrollView style={styles.box} contentContainerStyle={{ padding: 12 }}>
        <Text selectable style={styles.msg}>
          {crash.name}: {crash.message}
        </Text>
        <Text selectable style={styles.stack}>
          {crash.stack}
        </Text>
        {later.map((c, i) => (
          <View key={i} style={{ marginTop: 14 }}>
            <Text selectable style={styles.later}>
              이어서 난 오류 {i + 2}: {c.name}: {c.message}
            </Text>
            <Text selectable style={styles.stack}>
              {c.stack.split('\n').slice(0, 6).join('\n')}
            </Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.row}>
        <Btn label="오류 내용 보내기" primary onPress={() => Share.share({ message: report }).catch(() => {})} />
        <Btn label="닫기" onPress={dismissCrash} />
      </View>
      <Btn
        block
        label="저장된 기록 초기화"
        onPress={async () => {
          await AsyncStorage.clear().catch(() => {});
          dismissCrash();
        }}
      />
      <Text style={styles.hint}>닫은 뒤에도 문제가 계속되면 앱을 완전히 종료하고 다시 실행해 주세요.</Text>
    </View>
  );
}

function Btn({ label, onPress, primary, block }: { label: string; onPress: () => void; primary?: boolean; block?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.btn, block && { flex: 0, alignSelf: 'stretch' }, primary && { backgroundColor: ACCENT }]}>
      <Text style={[styles.btnText, primary && { color: '#000' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: BG, paddingTop: 72, paddingHorizontal: 16, paddingBottom: 32, gap: 12, zIndex: 9999 },
  title: { color: TEXT, fontSize: 26, fontWeight: '900' },
  sub: { color: MUTED, fontSize: 14, fontWeight: '600' },
  box: { flex: 1, backgroundColor: '#141B24', borderRadius: 14, borderWidth: 1, borderColor: '#1C2530' },
  msg: { color: '#FF6B6B', fontSize: 15, fontWeight: '800' },
  later: { color: '#FFB86B', fontSize: 13, fontWeight: '800' },
  stack: { color: MUTED, fontSize: 11, marginTop: 10, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
  row: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1C2530', borderWidth: 1, borderColor: '#2C3846', paddingHorizontal: 12 },
  btnText: { color: TEXT, fontSize: 16, fontWeight: '900' },
  hint: { color: MUTED, fontSize: 12, fontWeight: '600', textAlign: 'center' },
});
