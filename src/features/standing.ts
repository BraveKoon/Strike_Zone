import { useCallback, useEffect, useMemo, useState } from 'react';
import { kstWeekKey } from '../core/dates';
import { teamContribution, topPercent, type PlayerRankingResult, type RankingResult } from '../core/ranking';
import { api } from '../services/api';
import { getState, playerWeekRow, useStore, weekRow } from '../state/store';

/** 내 구단 순위/기여도. pollMs를 주면 해당 주기로 갱신(구단 랭킹 탭: 30초 = '실시간'). */
export function useStanding(pollMs = 0) {
  const teamId = useStore((s) => s.teamId);
  const answers = useStore((s) => s.answers);
  const [result, setResult] = useState<RankingResult | null>(null);
  const [loading, setLoading] = useState(true);
  const me = useMemo(() => weekRow(getState()), [teamId, answers]);

  const refresh = useCallback(async () => {
    const r = await api.getTeamRanking(kstWeekKey(Date.now()), me);
    setResult(r);
    setLoading(false);
  }, [me]);

  useEffect(() => {
    refresh();
    if (!pollMs) return;
    const id = setInterval(refresh, pollMs);
    return () => clearInterval(id);
  }, [refresh, pollMs]);

  const myRow = result?.rows.find((r) => r.teamId === teamId) ?? null;
  const contribution = result && me ? teamContribution(me, result.leagueMean, result.options.perUserCap) : null;
  return { result, loading, refresh, me, myRow, rank: myRow?.rank ?? null, contribution };
}

/** 내 개인 랭킹(주간 점수 기준). 기록이 없으면 me/myRow가 null. */
export function usePlayerStanding(pollMs = 0) {
  const rounds = useStore((s) => s.rounds);
  const nickname = useStore((s) => s.nickname);
  const teamId = useStore((s) => s.teamId);
  const [result, setResult] = useState<PlayerRankingResult | null>(null);
  const [loading, setLoading] = useState(true);
  const me = useMemo(() => playerWeekRow(getState()), [rounds, nickname, teamId]);

  const refresh = useCallback(async () => {
    const r = await api.getPlayerRanking(kstWeekKey(Date.now()), me);
    setResult(r);
    setLoading(false);
  }, [me]);

  useEffect(() => {
    refresh();
    if (!pollMs) return;
    const id = setInterval(refresh, pollMs);
    return () => clearInterval(id);
  }, [refresh, pollMs]);

  const myRow = me && result ? result.rows.find((r) => r.userId === me.userId) ?? null : null;
  return { result, loading, me, myRow, rank: myRow?.rank ?? null, percent: myRow && result ? topPercent(myRow.rank, result.total) : null };
}
