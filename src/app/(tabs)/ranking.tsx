import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatCountdown, kstWeekKey, msUntilWeekEnd, weekLabel } from '../../core/dates';
import { LINE, SURFACE, SURFACE_2, TEXT, TEXT_MUTED, teamName, teamTheme } from '../../core/teams';
import type { PlayerRankRow } from '../../core/ranking';
import { usePlayerStanding, useStanding } from '../../features/standing';
import { api } from '../../services/api';
import { useStore } from '../../state/store';
import { Button, Card, Chip, FadeIn, Muted, Pill, PressCard, Screen, T, TeamBadge } from '../../ui/primitives';
import { useTheme } from '../../ui/theme';

function PlayerBoard({ player, onPlay }: { player: ReturnType<typeof usePlayerStanding>; onPlay: () => void }) {
  const th = useTheme();
  const rows = player.result?.rows ?? [];
  const top = rows.slice(0, 20);
  const mine = player.myRow;
  const outside = mine && mine.rank > 20 ? mine : null;
  const topN = player.result?.topRounds ?? 10;
  return (
    <View style={{ gap: 12 }}>
      {mine ? (
        <Card accent>
          <Muted size={12} weight="800">내 개인 순위 (이번 주)</Muted>
          <View style={styles.between}>
            <T size={40} weight="800" color={th.accent}>{mine.rank}위</T>
            <T size={16} weight="800">상위 {player.percent}%</T>
          </View>
          <Muted size={13} weight="600">
            주간 점수 {mine.score.toLocaleString('ko-KR')}점 · 반영 {mine.counted}/{topN}판 · 정확도 {(mine.accuracy * 100).toFixed(0)}%
          </Muted>
          {mine.counted < topN ? <Muted size={12} weight="600" style={{ marginTop: 2 }}>한 판 더 하면 점수가 쌓여요. 이번 주 최고 {topN}판까지 반영돼요.</Muted> : null}
        </Card>
      ) : (
        <Card style={{ gap: 10 }}>
          <T size={16} weight="800">한 판 하면 개인 랭킹에 올라가요</T>
          <Muted size={13} weight="600">난이도가 높은 공을 맞힐수록 점수가 커요. 가입 없이 바로 도전해요.</Muted>
          <Button label="한 판 하러 가기" onPress={onPlay} />
        </Card>
      )}
      {top.map((r) => <PlayerRow key={r.userId} r={r} mine={r.userId === mine?.userId} />)}
      {outside ? (
        <>
          <Muted size={20} weight="800" center>⋮</Muted>
          <PlayerRow r={outside} mine />
        </>
      ) : null}
      <Muted size={12} weight="600">
        주간 점수 = 이번 주 한 판 점수 중 상위 {topN}판의 합이에요. 한 구는 정답 100점에 난이도 보너스(경계선에 가까울수록 최대 +100), 속도(최대 +50), 연속 정답(최대 +40)이 더해져요. 구단 순위는 공정을 위해 정확도만 사용해요. 월요일 00:00에 리셋돼요{api.simulated ? ' · 시뮬레이션 집계' : ''}.
      </Muted>
    </View>
  );
}

function PlayerRow({ r, mine }: { r: PlayerRankRow; mine: boolean }) {
  const th = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${r.rank}위 ${mine ? '나' : r.nickname}, 주간 점수 ${r.score}점, 정확도 ${Math.round(r.accuracy * 100)}퍼센트`}
      style={[styles.prow, mine && { borderColor: th.accent, borderWidth: 2 }]}>
      <View style={[styles.rank, r.rank <= 3 && { backgroundColor: MEDAL[r.rank - 1] }]}>
        <T size={15} weight="800" color={r.rank <= 3 ? '#1A2230' : TEXT_MUTED}>{r.rank}</T>
      </View>
      <TeamBadge teamId={r.teamId} size={32} />
      <View style={{ flex: 1 }}>
        <T size={15} weight="800" numberOfLines={1}>{mine ? `${r.nickname} (나)` : r.nickname}</T>
        <Muted size={12} weight="600">정확도 {Math.round(r.accuracy * 100)}% · {r.rounds}판</Muted>
      </View>
      <T size={17} weight="800" color={mine ? th.accent : TEXT}>{r.score.toLocaleString('ko-KR')}</T>
    </View>
  );
}

const MEDAL = ['#F2D36B', '#D5D8DE', '#E3B58A'] as const; // 금·은·동(밝은 톤, 글자는 잉크색이라 대비 충분)

export default function Ranking() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const th = useTheme();
  const teamId = useStore((s) => s.teamId);
  const leagues = useStore((s) => s.leagues);
  const [seg, setSeg] = useState<'team' | 'player' | 'league'>('team');
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState('');
  const standing = useStanding(30000); // 30초 폴링 = 준실시간
  const player = usePlayerStanding(30000);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const rows = standing.result?.rows ?? [];
  const range = useMemo(() => {
    const a = rows.map((r) => r.accuracy);
    return { min: Math.min(...a, 0.5), max: Math.max(...a, 0.51) };
  }, [rows]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 14, paddingBottom: 40, gap: 14 }} showsVerticalScrollIndicator={false}>
        <View>
          <Muted size={13} weight="600">이번 주 시즌 · {weekLabel(kstWeekKey(now))}</Muted>
          <T size={28} weight="800">랭킹</T>
          <Muted size={14} weight="700">시즌 종료까지 {formatCountdown(msUntilWeekEnd(now))} · 월요일 00:00 리셋{api.simulated ? ' · 시뮬레이션 집계' : ''}</Muted>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="구단 대항전" selected={seg === 'team'} onPress={() => setSeg('team')} />
          <Chip label="개인 랭킹" selected={seg === 'player'} onPress={() => setSeg('player')} />
          <Chip label="내 리그" selected={seg === 'league'} onPress={() => setSeg('league')} />
        </View>

        {seg === 'team' ? (
          <>
            {teamId && standing.myRow ? (
              <Card accent>
                <Muted size={12} weight="800">나의 구단 기여도 (이번 주)</Muted>
                <T size={40} weight="900" color={th.accent}>{standing.contribution == null ? '-' : `${standing.contribution >= 0 ? '+' : ''}${standing.contribution.toFixed(1)}`}</T>
                <Muted size={13} weight="600">내가 평균 팬보다 {teamName(teamId)}에 정답을 몇 개 더 보탰는지예요. 시도 {standing.me?.attempts ?? 0}회 · 정답 {standing.me?.correct ?? 0}회</Muted>
              </Card>
            ) : (
              <Card>
                <T size={16} weight="900">응원 구단을 고르면 내 기여도가 보여요</T>
                <View style={{ height: 10 }} />
                <Button label="응원 구단 선택" onPress={() => router.push('/team')} />
              </Card>
            )}
            {rows.map((r) => {
              const th2 = teamTheme(r.teamId);
              const mine = r.teamId === teamId;
              const pct = (r.accuracy * 100).toFixed(1);
              const w = 0.35 + 0.65 * ((r.accuracy - range.min) / Math.max(0.0001, range.max - range.min));
              return (
                <View
                  key={r.teamId}
                  accessible
                  accessibilityLabel={`${r.rank}위 ${teamName(r.teamId)} 정확도 ${pct}퍼센트, 참여 ${r.players}명${r.provisional ? ', 잠정' : ''}${mine ? ', 내 구단' : ''}`}
                  style={[styles.row, mine && { borderColor: th.accent, borderWidth: 2 }]}>
                  <View style={[styles.rank, r.rank <= 3 && { backgroundColor: MEDAL[r.rank - 1] }]}>
                    <T size={15} weight="800" color={r.rank <= 3 ? '#1A2230' : TEXT_MUTED}>{r.rank}</T>
                  </View>
                  <TeamBadge teamId={r.teamId} size={38} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={styles.between}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                        <T size={16} weight="800" numberOfLines={1} style={{ flexShrink: 1 }}>{teamName(r.teamId)}</T>
                        {mine ? <Pill label="내 구단" color={th.accent} bg="#FFFFFF" /> : null}
                      </View>
                      <T size={18} weight="800" color={th2.accent}>{pct}%</T>
                    </View>
                    <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(w * 100)}%`, backgroundColor: th2.accent }]} /></View>
                    <Muted size={12} weight="700">{r.players.toLocaleString('ko-KR')}명 참여{r.provisional ? ' · 잠정(표본 적음)' : ''}</Muted>
                  </View>
                </View>
              );
            })}
            <Muted size={12} weight="600">순위는 '정확도'만 사용해요(속도·난이도 보너스 제외). 1인당 주간 100구까지만 반영하고, 표본이 적은 구단은 리그 평균 쪽으로 보정돼요.</Muted>
          </>
        ) : seg === 'player' ? (
          <PlayerBoard player={player} onPlay={() => router.push('/play')} />
        ) : (
          <View style={{ gap: 12 }}>
            {leagues.length === 0 ? (
              <Card style={{ gap: 6 }}>
                <T size={16} weight="700">아직 참여한 리그가 없어요</T>
                <Muted size={14} weight="600">친구와 초대 링크로 우리끼리 순위표를 만들어 보세요.</Muted>
              </Card>
            ) : null}
            {leagues.map((l) => (
              <PressCard key={l.code} label={`${l.name} 리그 열기`} onPress={() => router.push({ pathname: '/l/[code]', params: { code: l.code } })} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 64 }}>
                <View style={{ flex: 1 }}>
                  <T size={17} weight="900">{l.name}</T>
                  <Muted size={13} weight="700">{l.kind === 'team' ? '구단 리그' : '친구 리그'} · 코드 {l.code}</Muted>
                </View>
                <T size={22} weight="800" color={th.accent}>›</T>
              </PressCard>
            ))}
            <Button label="새 리그 만들기" onPress={() => router.push('/league/new')} />
            <Card style={{ gap: 8 }}>
              <T size={15} weight="900">초대 코드로 참여</T>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                placeholder="예: K7M2QX"
                placeholderTextColor={TEXT_MUTED}
                autoCapitalize="characters"
                accessibilityLabel="초대 코드 입력"
                style={styles.input}
              />
              <Button variant="secondary" label="참여하기" disabled={code.length < 6} onPress={() => router.push({ pathname: '/l/[code]', params: { code } })} />
            </Card>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 18, backgroundColor: SURFACE, borderWidth: 1, borderColor: LINE, minHeight: 80 },
  prow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: SURFACE, borderWidth: 1, borderColor: LINE, minHeight: 64 },
  rank: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#EFEDE4', alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  track: { height: 8, borderRadius: 4, backgroundColor: SURFACE_2, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  input: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: '#C4BFAE', backgroundColor: SURFACE, color: TEXT, paddingHorizontal: 14, fontSize: 20, fontWeight: '900', letterSpacing: 4 },
});
