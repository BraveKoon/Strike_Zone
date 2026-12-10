#!/usr/bin/env node
/**
 * 네이티브(iOS) 번들의 "모듈 초기화" 검증. 폰(Hermes)에는 `process.emitWarning` 같은 Node 전용 API가 없는데,
 * 웹/Node 테스트는 이를 잡지 못해 3D가 폰에서만 실패했다(0.2.x~0.3.1). 이 스크립트는
 *  1) 실제 iOS 번들을 만들고(expo export:embed, 앱과 같은 변환)
 *  2) Node vm 샌드박스(process={} · Node 전용 전역 없음 · 네이티브 모듈은 스텁)에서 3D 체인 등을 require해 본다.
 * 한계: 네이티브 모듈이 실제로 있는지/GL 컨텍스트가 만들어지는지는 검증하지 못한다(실기기 확인 필요).
 *   사용: node scripts/verify-native-init.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';

const dir = join(tmpdir(), 'strzone-native-init');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const bundle = join(dir, 'main.jsbundle');
execFileSync('npx', ['expo', 'export:embed', '--platform', 'ios', '--entry-file', 'scripts/native-init/entry.js', '--bundle-output', bundle, '--assets-dest', dir, '--dev', 'false', '--minify', 'false'], {
  stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, NODE_ENV: 'production' },
});

// 번들 끝의 __r(...) 자동 실행(RN InitializeCore·진입점)을 떼어내고, 진입점만 직접 실행한다.
let src = readFileSync(bundle, 'utf8');
let entryId = null;
for (;;) {
  const m = src.match(/\n__r\((\d+)\);\s*$/);
  if (!m) break;
  entryId ??= Number(m[1]); // 맨 끝의 __r이 진입점(그 앞은 RN 초기화 모듈)
  src = src.slice(0, m.index);
}

class Stub {
  addListener() {
    return { remove() {} };
  }
  removeAllListeners() {}
  emit() {}
}
const stubMod = () =>
  new Proxy(function () {}, {
    get: (_, k) => (k === 'then' ? undefined : k === 'addListener' ? () => ({ remove() {} }) : stubMod()),
    apply: () => Promise.resolve(),
    construct: () => ({}),
  });
const dims = { width: 390, height: 844, scale: 3, fontScale: 1 };
const nativeModuleProxy = new Proxy(
  {},
  {
    get: (_, k) =>
      k === 'then' || /DevLauncher|DevMenu|DevSettings/.test(String(k))
        ? undefined
        : new Proxy({}, { get: (_t, m) => (m === 'getConstants' ? () => ({ Dimensions: { window: dims, screen: dims }, isTesting: false, osVersion: '27.3', interfaceIdiom: 'phone', forceTouchAvailable: false, systemName: 'iOS', isMacCatalyst: false, StatusBarHeight: 47 }) : () => Promise.resolve()) }),
  },
);

const sb = {};
Object.assign(sb, {
  globalThis: sb, global: sb, window: sb, self: sb,
  console: { log() {}, warn() {}, error() {}, info() {}, debug() {}, trace() {} },
  setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask,
  requestAnimationFrame: (f) => setTimeout(f, 16), cancelAnimationFrame: clearTimeout,
  navigator: { product: 'ReactNative', userAgent: 'hermes' },
  nativePerformanceNow: () => performance.now(), performance: { now: () => performance.now() },
  nativeModuleProxy, __turboModuleProxy: () => null, nativeFabricUIManager: {},
  __fbBatchedBridge: { registerCallableModule() {}, callFunctionReturnFlushedQueue() {} },
  // Hermes가 기본 제공하는 것만(atob/btoa/TextEncoder 등). Node 전용(process 확장, Buffer, TextDecoder)은 일부러 제외
  atob, btoa, TextEncoder, URL, URLSearchParams, AbortController, Event, EventTarget,
  expo: {
    EventEmitter: Stub, NativeModule: Stub, SharedObject: Stub, SharedRef: Stub,
    modules: new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : stubMod()) }),
    uuidv4: () => 'x', uuidv5: () => 'x', getViewConfig: () => ({}), reloadAppAsync() {}, registerWebModule() {},
  },
});
vm.createContext(sb);
vm.runInContext(src, sb, { filename: 'main.jsbundle' });
try {
  sb.__r(entryId);
} catch (e) {
  console.error('진입점 실행 실패:', e && e.stack);
  process.exit(1);
}
const out = sb.__diagOut ?? [];
console.log(out.join('\n'));
if (out.length === 0 || out.some((l) => l.startsWith('FAIL'))) {
  console.error('\n네이티브 모듈 초기화 검증 실패');
  process.exit(1);
}
console.log('\n네이티브 모듈 초기화 검증 통과');
