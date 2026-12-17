import { storage as AsyncStorage } from '../services/storage';
import { useSyncExternalStore } from 'react';
import { kstWeekKey } from '../core/dates';
import { EMPTY_STREAK, recordPlay, type StreakState } from '../core/streak';
import type { AnswerRecord, Call, Pitch } from '../core/types';
import type { PlayerWeekRow, UserWeekRow } from '../core/ranking';

/** 가입 없이 시작: 로컬 익명 프로필. 서버 연동 시 anonId로 익명 계정을 만들고 이후 소셜 로그인으로 승격(docs/03). */
export interface RoundPitchResult {
  pitch: Pitch;
  userCall: Call | 'timeout';
  truth: Call;
  correct: boolean;
  rtMs: number;
  score: number;
  edgeMarginIn: number;
}
export interface RoundRecord {
  id: string;
  ts: number;
  mode: 'quick';
  results: RoundPitchResult[];
}
export interface LeagueRef {
  code: string;
  name: string;
  kind: 'friends' | 'team';
  mine: boolean;
}
export interface Settings {
  notify: boolean;
  haptics: boolean;
  /** 접근성: 판정 시간 제한 해제(속도 보너스 0, 정확도는 동일하게 집계) */
  relaxedTiming: boolean;
  notifyAsked: boolean;
  /** 3D 판정 연출(끄면 2D 간단 보기: 저사양 기기·멀미 민감 사용자용) */
  render3d: boolean;
}
export interface AppState {
  hydrated: boolean;
  anonId: string;
  nickname: string;
  teamId: string | null;
  createdAt: number;
  answers: AnswerRecord[];
  rounds: RoundRecord[];
  votes: Record<string, { call: Call; ts: number }>;
  streak: StreakState;
  leagues: LeagueRef[];
  settings: Settings;
  /**
   * 3D 크래시 가드: 3D 렌더를 시작하기 직전에 true로 저장하고, 첫 프레임들이 그려지면 false로 되돌린다.
   * 앱이 시작되었는데 이 값이 true로 남아 있으면 직전 3D 시도가 앱을 종료시킨 것이므로 3D를 자동으로 끈다
   * (네이티브 크래시는 JS 에러 경계로 못 잡고, 앱이 바로 죽으면 설정 화면에도 못 들어가기 때문).
   */
  gl3dProbe: boolean;
  /** 크래시 가드가 3D를 자동으로 껐음(내 기록 설정에 안내 표시) */
  render3dAutoOff: boolean;
  /** 0.3.1: 3D 불러오기 실패가 가드를 잘못 작동시켜 3D가 꺼진 기기를 한 번 복구했는지(복구는 1회만) */
  render3dReset?: boolean;
}

const KEY = 'strzone:v1';
const MAX_ANSWERS = 600;
const MAX_ROUNDS = 60;

const rid = () => Math.random().toString(36).slice(2, 10);
const initial = (): AppState => ({
  hydrated: false,
  anonId: `anon-${rid()}${rid()}`,
  nickname: `팬${Math.floor(1000 + Math.random() * 9000)}`,
  teamId: null,
  createdAt: Date.now(),
  answers: [],
  rounds: [],
  votes: {},
  streak: EMPTY_STREAK,
  leagues: [],
  settings: { notify: false, haptics: true, relaxedTiming: false, notifyAsked: false, render3d: true },
  gl3dProbe: false,
  render3dAutoOff: false,
});

let state: AppState = initial();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persistNow(): Promise<void> {
  const { hydrated: _h, ...persist } = state;
  return AsyncStorage.setItem(KEY, JSON.stringify(persist)).catch(() => {});
}

function emit() {
  listeners.forEach((l) => l());
  if (!state.hydrated) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    persistNow();
  }, 250);
}
function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  emit();
}

export const getState = () => state;
export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => selector(state),
    () => selector(state),
  );
}

export async function hydrate() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<AppState>;
      state = { ...initial(), ...saved, settings: { ...initial().settings, ...saved.settings }, hydrated: true };
      if (saved.render3dAutoOff && !saved.render3dReset && !saved.gl3dProbe) {
        // 0.2.6~0.3.0: 3D 모듈 불러오기 실패 때도 가드가 3D를 꺼 버렸다 → 한 번만 되돌려 다시 시도(진짜 크래시면 가드가 다시 끈다)
        state = { ...state, render3dAutoOff: false, render3dReset: true, settings: { ...state.settings, render3d: true } };
        persistNow();
      } else if (saved.gl3dProbe) {
        // 직전 3D 시도가 끝나지 못하고 앱이 종료됨 → 3D를 끄고 2D로 복구
        state = { ...state, gl3dProbe: false, render3dAutoOff: true, render3dReset: true, settings: { ...state.settings, render3d: false } };
        persistNow();
      }
    } else state = { ...state, hydrated: true };
  } catch {
    state = { ...state, hydrated: true };
  }
  emit();
}

export const actions = {
  setTeam: (teamId: string | null) => set({ teamId }),
  setNickname: (nickname: string) => set({ nickname: nickname.slice(0, 12) || state.nickname }),
  updateSettings: (p: Partial<Settings>) =>
    set({ settings: { ...state.settings, ...p }, ...(p.render3d === true ? { render3dAutoOff: false } : {}) }),
  /** 3D 시작 직전 호출. 저장이 끝난 뒤 resolve → 그 다음에 3D를 만든다 */
  async armGl3dProbe() {
    state = { ...state, gl3dProbe: true };
    await persistNow();
  },
  /** 크래시 리포터가 3D를 껐을 때 안내 표시용 */
  markRender3dAutoOff() {
    set({ render3dAutoOff: true, render3dReset: true });
  },
  /** 3D가 정상적으로 그려진 뒤 호출 */
  clearGl3dProbe() {
    if (state.gl3dProbe) set({ gl3dProbe: false });
  },
  addLeague: (l: LeagueRef) =>
    set({ leagues: state.leagues.some((x) => x.code === l.code) ? state.leagues : [...state.leagues, l] }),
  completeRound(round: RoundRecord) {
    const answers: AnswerRecord[] = round.results.map((r, i) => ({
      id: `${round.id}:${i}`,
      roundId: round.id,
      mode: 'quick',
      pitchId: r.pitch.id,
      ts: round.ts,
      userCall: r.userCall,
      truth: r.truth,
      correct: r.correct,
      rtMs: r.rtMs,
      score: r.score,
      edgeMarginIn: r.edgeMarginIn,
      plateX: r.pitch.plateX,
      plateZ: r.pitch.plateZ,
      batterHeightCm: r.pitch.batterHeightCm,
    }));
    set({
      rounds: [round, ...state.rounds].slice(0, MAX_ROUNDS),
      answers: [...state.answers, ...answers].slice(-MAX_ANSWERS),
      streak: recordPlay(state.streak, round.ts),
    });
  },
  /** 오늘의 논란 판정 투표: 정확도 집계에도 포함(ABS와 일치 여부) */
  vote(pitch: Pitch, call: Call, truth: Call, edgeMarginIn: number, ts = Date.now()) {
    if (state.votes[pitch.id]) return;
    const rec: AnswerRecord = {
      id: `vote:${pitch.id}`,
      roundId: `daily:${pitch.id}`,
      mode: 'daily',
      pitchId: pitch.id,
      ts,
      userCall: call,
      truth,
      correct: call === truth,
      rtMs: 0,
      score: 0,
      edgeMarginIn,
      plateX: pitch.plateX,
      plateZ: pitch.plateZ,
      batterHeightCm: pitch.batterHeightCm,
    };
    set({
      votes: { ...state.votes, [pitch.id]: { call, ts } },
      answers: [...state.answers, rec].slice(-MAX_ANSWERS),
      streak: recordPlay(state.streak, ts),
    });
  },
};

/** 이번 주(KST) 내 기록 → 랭킹 입력 행 */
export function weekRow(s: AppState, now = Date.now()): UserWeekRow | null {
  if (!s.teamId) return null;
  const wk = kstWeekKey(now);
  const mine = s.answers.filter((a) => kstWeekKey(a.ts) === wk);
  return { userId: s.anonId, teamId: s.teamId, attempts: mine.length, correct: mine.filter((a) => a.correct).length };
}

/** 이번 주(KST) 내 한 판 기록 → 개인 랭킹 입력 행(한 판 = 5구 점수 합) */
export function playerWeekRow(s: AppState, now = Date.now()): PlayerWeekRow | null {
  const wk = kstWeekKey(now);
  const rounds = s.rounds
    .filter((r) => kstWeekKey(r.ts) === wk)
    .map((r) => ({ score: r.results.reduce((a, x) => a + x.score, 0), correct: r.results.filter((x) => x.correct).length, attempts: r.results.length }));
  if (rounds.length === 0) return null;
  return { userId: s.anonId, nickname: s.nickname, teamId: s.teamId, rounds };
}
