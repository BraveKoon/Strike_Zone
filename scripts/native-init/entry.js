// 폰(Hermes)과 비슷한 샌드박스에서 "모듈 초기화"가 통과하는지 확인하는 진단 진입점(scripts/verify-native-init.mjs가 번들해서 실행).
// 앱과 같은 순서: polyfills를 먼저 불러온 뒤 3D 체인을 불러온다.
const out = [];
function t(name, f) {
  try {
    f();
    out.push('OK   ' + name);
  } catch (e) {
    out.push('FAIL ' + name + ': ' + (e && e.message) + '\n' + String((e && e.stack) || '').split('\n').slice(0, 5).join('\n'));
  }
}
t('polyfills', () => require('../../src/services/polyfills'));
t('three', () => require('three'));
t('expo-gl', () => require('expo-gl'));
t('expo-asset', () => require('expo-asset'));
t('@react-three/fiber(native)', () => require('@react-three/fiber'));
t('PitchStage3D', () => require('../../src/features/play/PitchStage3D'));
t('Stage', () => require('../../src/features/play/Stage'));
t('expo-notifications', () => require('expo-notifications'));
t('expo-haptics', () => require('expo-haptics'));
t('async-storage', () => require('@react-native-async-storage/async-storage'));
globalThis.__diagOut = out;
