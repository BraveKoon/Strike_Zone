import { addDays, kstWeekKey } from '../core/dates';
import { buildDailyControversies } from '../core/pitchGen';
import { hash01, createRng } from '../core/prng';
import { computePlayerRanking, computeTeamRanking, type PlayerRankingResult, type PlayerWeekRow, type RankingResult, type UserWeekRow } from '../core/ranking';
import { TEAMS } from '../core/teams';
import { simulateFanVotes, type TeamVotes } from '../core/fanVotes';
import type { Pitch } from '../core/types';

/**
 * 서버 경계. 앱 화면은 이 인터페이스만 본다.
 *  - MockApi (기본): 서버 없이 동작하는 시뮬레이션. 화면에 항상 '시뮬레이션' 배지 표기.
 *  - SupabaseApi (알파 이후): supabase/schema.sql의 RPC를 호출. 구현 시 같은 시그니처를 맞추면 화면 수정 없음.
 *  투구 데이터 출처 교체(simulated → licensed)도 이 경계 뒤에서 일어난다.
 */
export interface ControversyItem {
  pitch: Pitch;
  votes: TeamVotes;
}
export interface LeagueView {
  code: string;
  name: string;
  kind: 'friends' | 'team';
  members: { name: string; accuracy: number; attempts: number; demo: boolean }[];
}
export interface Api {
  readonly simulated: boolean;
  getTeamRanking(weekKey: string, me: UserWeekRow | null): Promise<RankingResult>;
  getPlayerRanking(weekKey: string, me: PlayerWeekRow | null): Promise<PlayerRankingResult>;
  getControversies(dayKey: string): Promise<ControversyItem[]>;
  getLeague(code: string): Promise<LeagueView | null>;
}

const TEAM_IDS = TEAMS.map((t) => t.id);

/** 구단별 가상 유저 풀: 같은 주/구단이면 같은 값, 30초 버킷마다 약간 증가 → '실시간' 느낌의 결정적 시뮬레이션 */
function simulatedUsers(weekKey: string, now: number): UserWeekRow[] {
  const bucket = Math.floor(now / 30000);
  const weekProgress = Math.min(1, Math.max(0.05, (now - Date.parse(weekKey + 'T00:00:00+09:00')) / (7 * 86400000)));
  const rows: UserWeekRow[] = [];
  for (const id of TEAM_IDS) {
    const rng = createRng(`team:${weekKey}:${id}`);
    const players = Math.round(rng.range(40, 260) * (0.4 + weekProgress));
    const skill = rng.normal(0.6, 0.035);
    for (let i = 0; i < players; i++) {
      const att = Math.round(rng.range(8, 70) * (0.6 + weekProgress * 0.4));
      const jitter = (hash01(`j:${id}:${i}:${bucket}`) - 0.5) * 0.01;
      const acc = Math.min(0.95, Math.max(0.3, skill + rng.normal(0, 0.08) + jitter));
      rows.push({ userId: `sim-${id}-${i}`, teamId: id, attempts: att, correct: Math.round(att * acc) });
    }
  }
  return rows;
}

const SIM_ADJ = ['날쌘', '냉철한', '조용한', '뜨거운', '든든한', '빠른', '꼼꼼한', '느긋한', '용감한', '눈 밝은'];
const SIM_NOUN = ['직관러', '포수', '심판', '불펜', '유격수', '외야수', '타자', '마무리', '스카우터', '응원단'];

/**
 * 가상 개인 랭커 풀: 같은 주면 같은 값, 주 후반으로 갈수록 판 수가 늘어난다.
 * 한 판 점수는 실제 점수식의 평균에 맞춘 근사(정답 1구 ≈ 175점, 정확도 = 실력)로 만든다.
 */
function simulatedPlayers(weekKey: string, now: number): PlayerWeekRow[] {
  const weekProgress = Math.min(1, Math.max(0.05, (now - Date.parse(weekKey + 'T00:00:00+09:00')) / (7 * 86400000)));
  const bucket = Math.floor(now / 30000);
  const rows: PlayerWeekRow[] = [];
  for (let i = 0; i < 320; i++) {
    const rng = createRng(`player:${weekKey}:${i}`);
    const skill = Math.min(0.92, Math.max(0.35, rng.normal(0.6, 0.11)));
    const nRounds = Math.max(1, Math.round(rng.range(1, 26) * (0.3 + weekProgress * 0.7)));
    const rounds = Array.from({ length: nRounds }, () => {
      let correct = 0;
      let score = 0;
      for (let k = 0; k < 5; k++) {
        if (rng.next() < skill) {
          correct++;
          score += 100 + rng.range(10, 85) + rng.range(5, 40) + 10 * Math.min(correct - 1, 4);
        }
      }
      return { score: Math.round(score), correct, attempts: 5 };
    });
    // 30초마다 한 판 정도 점수가 미세하게 바뀌어 '실시간' 느낌만 준다
    const wiggle = Math.round((hash01(`w:${i}:${bucket}`) - 0.5) * 6);
    rounds[0] = { ...rounds[0], score: Math.max(0, rounds[0].score + wiggle) };
    rows.push({ userId: `sim-p-${i}`, nickname: `${SIM_ADJ[rng.int(0, SIM_ADJ.length - 1)]} ${SIM_NOUN[rng.int(0, SIM_NOUN.length - 1)]}`, teamId: TEAM_IDS[rng.int(0, TEAM_IDS.length - 1)], rounds });
  }
  return rows;
}

export const mockApi: Api = {
  simulated: true,
  async getTeamRanking(weekKey, me) {
    const rows = simulatedUsers(weekKey, Date.now());
    if (me && me.attempts > 0) rows.push(me);
    return computeTeamRanking(rows, { allTeamIds: TEAM_IDS });
  },
  async getPlayerRanking(weekKey, me) {
    const rows = simulatedPlayers(weekKey, Date.now());
    if (me && me.rounds.length > 0) rows.push(me);
    return computePlayerRanking(rows);
  },
  async getControversies(dayKey) {
    return buildDailyControversies(dayKey).map((pitch) => ({ pitch, votes: simulateFanVotes(pitch, TEAM_IDS) }));
  },
  async getLeague(code) {
    const rng = createRng(`league:${code}`);
    const names = ['동네야구왕', '직관러', '심판킬러', '불펜포수', '내야안타'];
    return {
      code,
      name: rng.pick(['우리 동기 리그', '직관 메이트', '가족 리그', '회사 야구부']),
      kind: 'friends',
      members: names.slice(0, rng.int(2, 5)).map((n) => ({
        name: n,
        accuracy: rng.range(0.5, 0.78),
        attempts: rng.int(10, 80),
        demo: true,
      })),
    };
  },
};

export const api: Api = mockApi;
export const currentWeekKey = () => kstWeekKey(Date.now());
export const prevWeekKey = () => addDays(currentWeekKey(), -7);

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 0/O, 1/I/L 제외
export function newLeagueCode(): string {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
}
export { leagueInviteUrl as inviteUrl } from '../config';
