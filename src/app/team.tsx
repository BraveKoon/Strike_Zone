import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LINE, TEAMS, teamTheme } from '../core/teams';
import { haptic } from '../services/haptics';
import { track } from '../services/analytics';
import { actions, useStore } from '../state/store';
import { Muted, PressCard, Screen, T, TeamBadge } from '../ui/primitives';

/** 응원 구단 선택: 가입 없이. 선택 즉시 앱 accent가 구단 컬러(AA 보정)로 바뀐다. */
export default function TeamPick() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const current = useStore((s) => s.teamId);
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 14 }}>
        <T size={28} weight="800">응원 구단을 골라요</T>
        <Muted size={14} weight="600">선택하면 이번 주 구단 대항전에 바로 합류해요. 구단은 언제든 바꿀 수 있어요.</Muted>
        <View style={styles.grid}>
          {TEAMS.map((t) => {
            const th = teamTheme(t.id);
            const sel = current === t.id;
            return (
              <View key={t.id} style={{ width: '48.5%' }}>
              <PressCard
                selected={sel}
                label={`${t.name}${sel ? ', 선택됨' : ''}`}
                onPress={() => {
                  haptic.correct();
                  actions.setTeam(t.id);
                  track('team_select', { team: t.id });
                  router.back();
                }}
                style={[styles.cell, { borderColor: sel ? th.accent : LINE, borderWidth: sel ? 2 : 1 }]}>
                <TeamBadge teamId={t.id} size={48} />
                <T size={15} weight="800" center numberOfLines={2}>{t.name}</T>
                {sel ? <T size={12} weight="800" color={th.accent}>✓ 선택됨</T> : <View style={{ height: 15 }} />}
              </PressCard>
              </View>
            );
          })}
        </View>
        <Muted size={11} weight="600">구단 컬러는 접근성(대비 4.5:1)을 위해 화면 배경에 맞게 자동 보정돼요. 공식 로고는 사용하지 않아요.</Muted>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { minHeight: 124, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14 },
});
