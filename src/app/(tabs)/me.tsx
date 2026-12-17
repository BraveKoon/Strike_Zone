import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { kstWeekKey } from '../../core/dates';
import { summarizeRound } from '../../core/scoring';
import { liveStreak } from '../../core/streak';
import { BAD, LINE, OK, teamName } from '../../core/teams';
import { usePlayerStanding, useStanding } from '../../features/standing';
import { requestPermission, syncNotifications } from '../../services/notifications';
import { actions, useStore } from '../../state/store';
import { Button, Card, FadeIn, Muted, Pill, Screen, SectionTitle, Stat, T, TeamBadge } from '../../ui/primitives';
import { useTheme } from '../../ui/theme';

export default function Me() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const th = useTheme();
  const { answers, rounds, streak, teamId, settings, nickname, render3dAutoOff } = useStore((s) => s);
  const standing = useStanding();
  const player = usePlayerStanding();
  const stats = useMemo(() => {
    const wk = kstWeekKey(Date.now());
    const week = answers.filter((a) => kstWeekKey(a.ts) === wk);
    const pct = (xs: typeof answers) => (xs.length ? `${Math.round((xs.filter((a) => a.correct).length / xs.length) * 100)}%` : '-');
    return { all: pct(answers), week: pct(week), total: answers.length, weekN: week.length };
  }, [answers]);
  const now = Date.now();

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 14, paddingBottom: 40, gap: 16 }} showsVerticalScrollIndicator={false}>
        <FadeIn>
          <Card style={styles.profile}>
            <TeamBadge teamId={teamId} size={56} />
            <View style={{ flex: 1, gap: 4 }}>
              <T size={24} weight="800" numberOfLines={1}>{nickname}</T>
              <Muted size={14} weight="600">{teamId ? teamName(teamId) : '응원 구단 미선택'}</Muted>
              <Pill label="가입 없이 이 기기에 저장돼요" />
            </View>
          </Card>
        </FadeIn>

        <View style={styles.grid}>
          <Stat label="이번 주 정확도" value={stats.week} />
          <Stat label="누적 정확도" value={stats.all} />
        </View>
        <View style={styles.grid}>
          <Stat label="연속 기록" value={`${liveStreak(streak, now)}일`} />
          <Stat label="최고 연속" value={`${streak.best}일`} />
        </View>
        <View style={styles.grid}>
          <Stat label="총 판정" value={`${stats.total}`} />
          <Stat label="구단 기여도" value={standing.contribution == null ? '-' : `${standing.contribution >= 0 ? '+' : ''}${standing.contribution.toFixed(1)}`} />
        </View>

        <View style={styles.grid}>
          <Stat label="이번 주 점수" value={player.myRow ? player.myRow.score.toLocaleString('ko-KR') : '-'} />
          <Stat label="개인 순위" value={player.rank ? `${player.rank}위` : '-'} />
        </View>

        <Button variant="secondary" label={teamId ? '응원 구단 변경' : '응원 구단 선택'} onPress={() => router.push('/team')} />

        <SectionTitle title="최근 한 판" />
        {rounds.length === 0 ? (
          <Card style={{ gap: 10, alignItems: 'flex-start' }}>
            <T size={16} weight="700">아직 기록이 없어요</T>
            <Muted size={14} weight="600">30초면 끝나요. 첫 판을 해볼까요?</Muted>
            <Button label="첫 판 시작" onPress={() => router.push('/play')} />
          </Card>
        ) : null}
        {rounds.slice(0, 8).map((r) => {
          const s = summarizeRound(r.results.map((x) => ({ correct: x.correct, score: x.score })));
          return (
            <Card key={r.id} style={styles.roundRow}>
              <View style={{ flex: 1 }}>
                <T size={16} weight="900">{Math.round(s.accuracy * 100)}% · {s.correct}/{s.total}</T>
                <Muted size={12} weight="700">{new Date(r.ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {s.score}점</Muted>
              </View>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {r.results.map((x, i) => <T key={i} size={14} weight="900" color={x.correct ? OK : BAD}>{x.correct ? '✓' : '✕'}</T>)}
              </View>
              <Button style={{ minWidth: 76 }} variant="secondary" label="공유" onPress={() => router.push({ pathname: '/share', params: { kind: 'round', id: r.id } })} />
            </Card>
          );
        })}

        <SectionTitle title="설정" />
        <Card style={{ gap: 4, paddingVertical: 8 }}>
          <Setting label="알림" sub="매일 17:30 · 연속 기록이 끊기기 직전" value={settings.notify} onChange={async (v) => {
            let ok = v;
            if (v) ok = await requestPermission();
            actions.updateSettings({ notify: ok, notifyAsked: true });
            syncNotifications({ enabled: ok, streak });
          }} />
          <Setting label="진동" sub="정답·오답 때 손끝으로 알려줘요" value={settings.haptics} onChange={(v) => actions.updateSettings({ haptics: v })} />
          <Setting label="3D 판정 연출" sub="끄면 2D로 간단하게 봐요" value={settings.render3d} onChange={(v) => actions.updateSettings({ render3d: v })} />
          <Setting label="시간 제한 없이 판정" sub="접근성 · 천천히 판단하고 싶을 때" last value={settings.relaxedTiming} onChange={(v) => actions.updateSettings({ relaxedTiming: v })} />
        </Card>
        {render3dAutoOff ? (
          <Card accent>
            <T size={14} weight="800">3D 화면이 이 기기에서 앱을 종료시켜 자동으로 꺼졌어요.</T>
            <Muted size={13} weight="600" style={{ marginTop: 4 }}>2D로 계속 즐길 수 있어요. 위 설정에서 다시 켜 볼 수 있습니다.</Muted>
          </Card>
        ) : null}
        <Muted size={12} weight="600">알파 단계에서는 실제 경기 영상·추적 데이터 대신 시뮬레이션 투구를 사용해요. 금전 보상·베팅 요소는 없어요.</Muted>
      </ScrollView>
    </Screen>
  );
}

function Setting({ label, sub, value, onChange, last }: { label: string; sub: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  const th = useTheme();
  return (
    <View style={[styles.setting, !last && { borderBottomWidth: 1 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={16} weight="700">{label}</T>
        <Muted size={12} weight="600">{sub}</Muted>
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={`${label}. ${sub}`} trackColor={{ true: th.accent, false: '#C4BFAE' }} thumbColor="#FFFFFF" />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 12 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  roundRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderBottomColor: LINE },
});
