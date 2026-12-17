import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, kstDayKey, kstWeekKey } from '../../core/dates';
import { judge } from '../../core/zone';
import { liveStreak, streakStatus } from '../../core/streak';
import { BAD, LINE, OK, SURFACE, TEAMS, teamName, teamShort, teamTheme } from '../../core/teams';
import { useStanding } from '../../features/standing';
import { api, type ControversyItem } from '../../services/api';
import { useStore } from '../../state/store';
import { Button, Card, FadeIn, Muted, Pill, PressCard, Screen, SectionTitle, T, TeamBadge, ZoneMark } from '../../ui/primitives';
import { useTheme } from '../../ui/theme';

const DOW = ['월', '화', '수', '목', '금', '토', '일'];

/** KST 시각에 맞춘 인사말 */
function greeting(ts: number): string {
  const h = new Date(ts + 9 * 3600 * 1000).getUTCHours();
  if (h < 5) return '늦은 밤이에요';
  if (h < 11) return '좋은 아침이에요';
  if (h < 17) return '좋은 오후예요';
  if (h < 22) return '좋은 저녁이에요';
  return '늦은 밤이에요';
}

export default function Today() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const th = useTheme();
  const teamId = useStore((s) => s.teamId);
  const streak = useStore((s) => s.streak);
  const votes = useStore((s) => s.votes);
  const rounds = useStore((s) => s.rounds);
  const [items, setItems] = useState<ControversyItem[]>([]);
  const now = Date.now();
  const day = kstDayKey(now);
  const standing = useStanding();
  const st = streakStatus(streak, now);
  const live = liveStreak(streak, now);

  useEffect(() => {
    api.getControversies(day).then(setItems);
  }, [day]);

  // 이번 주(월~일) 출석 표시
  const week = useMemo(() => {
    const mon = kstWeekKey(now);
    const played = new Set(rounds.map((r) => kstDayKey(r.ts)));
    return Array.from({ length: 7 }, (_, i) => {
      const key = addDays(mon, i);
      return { key, dow: DOW[i], played: played.has(key), today: key === day, future: key > day };
    });
  }, [rounds, day, now]);
  const playedCount = week.filter((d) => d.played).length;
  const playedToday = week.some((d) => d.today && d.played);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 14, paddingBottom: 40, gap: 20 }} showsVerticalScrollIndicator={false}>
        <FadeIn>
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 4 }}>
              <Muted size={14} weight="600">{greeting(now)}</Muted>
              <T size={26} weight="800" maxScale={1.3} style={{ lineHeight: 34 }}>
                {teamId ? `${teamShort(teamId)} 팬,\n오늘도 판정 한 판` : '우리 구단 팬이\n심판보다 정확하다'}
              </T>
            </View>
            <View
              accessible
              accessibilityLabel={`연속 기록 ${live}일${st === 'at_risk' ? ', 오늘 안 하면 끊겨요' : ''}`}
              style={[styles.streak, st === 'at_risk' && { borderColor: BAD, backgroundColor: '#FDF1EE' }]}>
              <Muted size={11} weight="700">연속</Muted>
              <T size={24} weight="800" color={st === 'at_risk' ? BAD : th.accent}>
                {live}
                <T size={13} weight="700" color={st === 'at_risk' ? BAD : th.accent}>일</T>
              </T>
            </View>
          </View>
        </FadeIn>

        <FadeIn delay={60}>
          <Card solid style={{ gap: 14, paddingVertical: 22, paddingHorizontal: 22 }}>
            <View pointerEvents="none" style={styles.heroDeco}>
              <ZoneMark size={60} color={th.onAccent} opacity={0.8} dot={th.onAccent} />
            </View>
            <Pill label="오늘의 퀴즈" color={th.accent} bg="#FFFFFF" />
            <T size={36} weight="800" maxScale={1.3} color={th.onAccent}>한 판 30초</T>
            <T size={15} weight="500" color={th.onAccent} style={{ opacity: 0.92, lineHeight: 22 }}>
              {playedToday ? '오늘 기록은 저장됐어요. 한 판 더 하면 정확도를 끌어올릴 수 있어요.' : '5구를 판정하고, ABS 정답과 바로 비교해요.'}
            </T>
            <View style={styles.facts}>
              {['5구', '약 30초', '가입 없이'].map((f) => (
                <View key={f} style={styles.fact}>
                  <T size={12} weight="700" color={th.onAccent}>{f}</T>
                </View>
              ))}
            </View>
            {st === 'at_risk' ? (
              <T size={14} weight="700" color={th.onAccent}>오늘 한 판을 끝내야 {streak.current}일 연속 기록이 이어져요</T>
            ) : null}
            <Button big variant="inverse" label={playedToday ? '한 판 더 하기' : '바로 시작'} onPress={() => router.push('/play')} />
          </Card>
        </FadeIn>

        {/* 이번 주 출석 */}
        <FadeIn delay={120}>
          <Card style={{ gap: 14 }}>
            <View style={styles.rowBetween}>
              <T size={16} weight="800">이번 주 출석</T>
              <Muted size={13} weight="700">{playedCount}/7일</Muted>
            </View>
            <View style={styles.weekRow} accessible accessibilityLabel={`이번 주 ${playedCount}일 참여. ${week.map((d) => `${d.dow}요일 ${d.played ? '완료' : d.today ? '오늘 아직' : d.future ? '예정' : '쉬었어요'}`).join(', ')}`}>
              {week.map((d) => (
                <View key={d.key} style={styles.dayCol}>
                  <View
                    style={[
                      styles.dayDot,
                      d.played && { backgroundColor: th.accent, borderColor: th.accent },
                      d.today && !d.played && { borderColor: th.accent, borderWidth: 2 },
                    ]}>
                    {d.played ? <T size={15} weight="800" color={th.onAccent}>✓</T> : null}
                  </View>
                  <Muted size={12} weight={d.today ? '800' : '600'} color={d.today ? th.accent : undefined}>{d.dow}</Muted>
                </View>
              ))}
            </View>
          </Card>
        </FadeIn>

        <FadeIn delay={180} style={{ gap: 12 }}>
          <SectionTitle title="오늘의 논란 판정" hint="매일 자정(KST) 갱신 · 시뮬레이션" />
          {items.map((it, i) => {
            const v = votes[it.pitch.id];
            const truth = judge(it.pitch).call;
            const same = v && v.call === truth;
            return (
              <PressCard
                key={it.pitch.id}
                label={`논란 판정 ${i + 1}. ${it.pitch.label}. ${v ? (same ? 'ABS와 일치' : 'ABS와 달랐음') : '아직 투표 전'}`}
                onPress={() => router.push({ pathname: '/controversy/[i]', params: { i: String(i), day } })}
                style={styles.ctr}>
                <View style={[styles.num, v && { backgroundColor: same ? '#E4F1E8' : '#FBE9E5' }]}>
                  <T size={16} weight="800" color={v ? (same ? OK : BAD) : th.accent}>{i + 1}</T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={16} weight="700" numberOfLines={1}>{it.pitch.label}</T>
                  <Muted size={12} weight="600">{v ? '내 투표 완료' : '당신의 판정은?'}</Muted>
                </View>
                {v ? (
                  <Pill label={same ? '✓ ABS 일치' : '✕ 달랐어요'} color={same ? OK : BAD} bg={same ? '#E4F1E8' : '#FBE9E5'} />
                ) : (
                  <Pill label="투표하기" color={th.accent} bg="#FFFFFF" />
                )}
                <Muted size={20} weight="600">›</Muted>
              </PressCard>
            );
          })}
        </FadeIn>

        <FadeIn delay={240}>
          {teamId ? (
            <PressCard label="구단 랭킹 보기" onPress={() => router.push('/ranking')} style={{ padding: 18, gap: 12 }}>
              <View style={styles.teamRow}>
                <TeamBadge teamId={teamId} size={46} />
                <View style={{ flex: 1 }}>
                  <Muted size={12} weight="700">이번 주 우리 구단</Muted>
                  <T size={17} weight="800">{teamName(teamId)}</T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T size={26} weight="800" color={th.accent}>{standing.rank ? `${standing.rank}위` : '집계 중'}</T>
                  <Muted size={13} weight="700">{standing.myRow ? `${(standing.myRow.accuracy * 100).toFixed(1)}%` : '-'}</Muted>
                </View>
              </View>
            </PressCard>
          ) : (
            <Card style={{ gap: 14 }}>
              <T size={17} weight="800">응원 구단을 고르면 구단 대항전에 참여해요</T>
              <View style={styles.dots}>
                {TEAMS.map((t) => (
                  <View key={t.id} style={[styles.teamDot, { backgroundColor: teamTheme(t.id).accent }]} />
                ))}
              </View>
              <Button label="응원 구단 선택" onPress={() => router.push('/team')} />
            </Card>
          )}
        </FadeIn>

        <FadeIn delay={300}>
          <Card style={{ gap: 6 }}>
            <T size={17} weight="800">친구와 미니 리그</T>
            <Muted size={14} weight="600" style={{ lineHeight: 21 }}>초대 링크 하나로 우리끼리 순위표를 만들어요.</Muted>
            <View style={{ height: 8 }} />
            <Button variant="secondary" label="리그 만들기" onPress={() => router.push('/league/new')} />
          </Card>
        </FadeIn>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  streak: { alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: LINE, backgroundColor: SURFACE, minWidth: 72 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  heroDeco: { position: 'absolute', right: 20, top: 20 },
  facts: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  fact: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)' },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { alignItems: 'center', gap: 6, flex: 1 },
  dayDot: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: LINE, backgroundColor: '#F7F5EE', alignItems: 'center', justifyContent: 'center' },
  ctr: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68 },
  num: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EFEDE4', alignItems: 'center', justifyContent: 'center' },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dots: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  teamDot: { width: 22, height: 22, borderRadius: 11 },
});
