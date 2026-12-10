/**
 * RN(Hermes)에 없는 Node 전용 API 보정. 가장 먼저 import되어야 한다(src/app/_layout.tsx, Stage.tsx).
 *  - three 0.187의 CommonJS 진입 파일(`three/build/three.cjs`)은 불러오는 즉시 `process.emitWarning(...)`을 호출한다.
 *    RN의 `process`에는 이 함수가 없어 `TypeError: undefined is not a function`으로 모듈 초기화가 실패하고,
 *    (r3f 네이티브가 `require('three')`로 그 파일을 쓰므로) 3D 전체가 폰에서 한 번도 뜨지 못했다(0.2.x 시작 크래시의 원인 계통).
 *    웹/Node에서는 `emitWarning`이 있어서 로컬 테스트로는 드러나지 않았다.
 */
const proc = (globalThis as unknown as { process?: { emitWarning?: unknown } }).process ?? (typeof process !== 'undefined' ? (process as { emitWarning?: unknown }) : undefined);
if (proc && typeof proc.emitWarning !== 'function') {
  proc.emitWarning = () => {};
}
export {};
