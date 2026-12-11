import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { BG, LINE, SURFACE, TEXT_MUTED } from '../../core/teams';
import { useTheme } from '../../ui/theme';

type IconProps = { color: ColorValue; focused: boolean };
const W = 2;

/** 이모지 대신 직접 그린 선 아이콘(색은 탭 상태에 따라). */
function DiamondIcon({ color, focused }: IconProps) {
  return (
    <Svg width={32} height={32} viewBox="0 0 26 26" accessibilityElementsHidden>
      <Path d="M13 3 L23 13 L13 23 L3 13 Z" fill={focused ? color : 'none'} fillOpacity={0.16} stroke={color} strokeWidth={W} strokeLinejoin="round" />
      <Circle cx={13} cy={13} r={2.2} fill={color} />
    </Svg>
  );
}
function BarsIcon({ color, focused }: IconProps) {
  return (
    <Svg width={32} height={32} viewBox="0 0 26 26" accessibilityElementsHidden>
      <Rect x={3.5} y={13} width={5} height={9} rx={1} fill={focused ? color : 'none'} fillOpacity={0.16} stroke={color} strokeWidth={W} />
      <Rect x={10.5} y={5} width={5} height={17} rx={1} fill={focused ? color : 'none'} fillOpacity={0.16} stroke={color} strokeWidth={W} />
      <Rect x={17.5} y={16} width={5} height={6} rx={1} fill={focused ? color : 'none'} fillOpacity={0.16} stroke={color} strokeWidth={W} />
    </Svg>
  );
}
function RecordIcon({ color, focused }: IconProps) {
  return (
    <Svg width={32} height={32} viewBox="0 0 26 26" accessibilityElementsHidden>
      <Circle cx={13} cy={9} r={4.2} fill={focused ? color : 'none'} fillOpacity={0.16} stroke={color} strokeWidth={W} />
      <Path d="M4.5 22.5 C4.5 17.8 8.2 15.5 13 15.5 C17.8 15.5 21.5 17.8 21.5 22.5" fill="none" stroke={color} strokeWidth={W} strokeLinecap="round" />
    </Svg>
  );
}

/** 하단 탭 3개: 오늘의 퀴즈 / 구단 랭킹 / 내 기록. 라벨은 항상 표시(아이콘 단독 금지 = 접근성). */
export default function TabsLayout() {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  // 높이를 고정하면 iPhone 하단 홈 인디케이터 여백이 높이를 잡아먹어 메뉴가 작아진다 → 여백을 따로 더한다
  const bottom = Math.max(insets.bottom, 8);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: th.accent,
        tabBarInactiveTintColor: TEXT_MUTED,
        tabBarStyle: { backgroundColor: SURFACE, borderTopColor: LINE, height: 68 + bottom, paddingTop: 10, paddingBottom: bottom },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '700', marginTop: 2 },
        sceneStyle: { backgroundColor: BG },
      }}>
      <Tabs.Screen name="index" options={{ title: '오늘의 퀴즈', tabBarIcon: (p) => <DiamondIcon color={p.color} focused={p.focused} /> }} />
      <Tabs.Screen name="ranking" options={{ title: '구단 랭킹', tabBarIcon: (p) => <BarsIcon color={p.color} focused={p.focused} /> }} />
      <Tabs.Screen name="me" options={{ title: '내 기록', tabBarIcon: (p) => <RecordIcon color={p.color} focused={p.focused} /> }} />
    </Tabs>
  );
}
