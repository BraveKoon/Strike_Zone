/**
 * AsyncStorage를 **처음 쓸 때** 불러오는 안전 래퍼.
 * 모듈을 import하는 순간(앱 시작 시) 네이티브 모듈 초기화가 실패하면 Metro가 오류를 삼키고 `undefined`를 돌려줘
 * 앱 전체가 시작하지 못한다. 여기서는 실패하면 메모리 저장소로 대체해 앱은 계속 동작하고, 원인은 `getStorageError()`로 확인한다.
 */
type Backend = {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
  clear(): Promise<void>;
};

const mem = new Map<string, string>();
const memory: Backend = {
  getItem: async (k) => (mem.has(k) ? (mem.get(k) as string) : null),
  setItem: async (k, v) => void mem.set(k, v),
  removeItem: async (k) => void mem.delete(k),
  clear: async () => mem.clear(),
};

let backend: Backend | null = null;
let storageError: string | null = null;

function load(): Backend {
  if (backend) return backend;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-async-storage/async-storage');
    const as = (mod?.default ?? mod) as Backend | undefined;
    if (!as || typeof as.getItem !== 'function') throw new Error('AsyncStorage 모듈이 비어 있음');
    backend = as;
  } catch (e) {
    storageError = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    backend = memory;
  }
  return backend;
}

/** 저장소를 불러오다 난 오류(없으면 null). 호출 시점에 한 번 로드를 시도한다. */
export function getStorageError(): string | null {
  load();
  return storageError;
}

const call = async <T>(f: (b: Backend) => Promise<T>, fallback: T): Promise<T> => {
  try {
    return await f(load());
  } catch {
    return fallback;
  }
};

export const storage: Backend = {
  getItem: (k) => call((b) => b.getItem(k), null),
  setItem: (k, v) => call((b) => b.setItem(k, v), undefined as void),
  removeItem: (k) => call((b) => b.removeItem(k), undefined as void),
  clear: () => call((b) => b.clear(), undefined as void),
};
