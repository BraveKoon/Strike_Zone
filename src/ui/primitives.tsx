import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { BG, LINE, SURFACE, TEXT, TEXT_MUTED, teamShort, teamTheme } from '../core/teams';
import { haptic } from '../services/haptics';
import { useTheme } from './theme';

/** 모션 시간 토큰 (요구: 150~300ms 마이크로 모션) */
export const MOTION = { fast: 150, base: 220, slow: 300 } as const;

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduce(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** 모션 줄이기 설정이면 0ms */
export function useDur() {
  const reduce = useReduceMotion();
  return (ms: number) => (reduce ? 0 : ms);
}

type TProps = {
  children?: ReactNode;
  size?: number;
  weight?: TextStyle['fontWeight'];
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** 큰 숫자용: 폰트 스케일 상한을 낮춰 레이아웃 붕괴 방지(AA 확대 대응은 상한 1.3 이상 유지) */
  maxScale?: number;
  accessibilityLabel?: string;
};
export function T({ children, size = 16, weight = '500', color = TEXT, center, style, numberOfLines, maxScale = 1.6, accessibilityLabel }: TProps) {
  // 밝은 톤에서는 900(블랙) 굵기가 답답해 보여 800까지만 쓴다.
  if (weight === '900') weight = '800';
  return (
    <Text
      accessibilityLabel={accessibilityLabel}
      numberOfLines={numberOfLines}
      maxFontSizeMultiplier={maxScale}
      style={[{ fontSize: size, fontWeight: weight, color, fontVariant: ['tabular-nums'], textAlign: center ? 'center' : 'auto' }, style]}>
      {children}
    </Text>
  );
}
export const Muted = (p: TProps) => <T color={TEXT_MUTED} {...p} />;

export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flex: 1, backgroundColor: BG }, style]}>{children}</View>;
}

/**
 * 기본: 흰 카드 + 얇은 테두리. accent: 왼쪽에 구단색 띠(스코어북 여백선).
 * solid: 구단색으로 꽉 채운 히어로 카드(글자는 onAccent).
 */
export function Card({ children, style, accent, solid }: { children: ReactNode; style?: StyleProp<ViewStyle>; accent?: boolean; solid?: boolean }) {
  const th = useTheme();
  return (
    <View style={[styles.card, solid && { backgroundColor: th.accent, borderColor: th.accent }, accent && !solid && { paddingLeft: 20 }, style]}>
      {accent && !solid ? <View style={[styles.stripe, { backgroundColor: th.accent }]} /> : null}
      {children}
    </View>
  );
}

/** 3x3 스트라이크존 도안(장식). 히어로 카드 우상단 등에 사용. */
export function ZoneMark({ size = 72, color = TEXT, opacity = 0.9, dot }: { size?: number; color?: string; opacity?: number; dot?: string }) {
  const u = size / 3;
  return (
    <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect x={1} y={1} width={size - 2} height={size - 2} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={2} />
      {[1, 2].map((i) => (
        <Line key={`v${i}`} x1={u * i} y1={1} x2={u * i} y2={size - 1} stroke={color} strokeOpacity={opacity * 0.5} strokeWidth={1} />
      ))}
      {[1, 2].map((i) => (
        <Line key={`h${i}`} x1={1} y1={u * i} x2={size - 1} y2={u * i} stroke={color} strokeOpacity={opacity * 0.5} strokeWidth={1} />
      ))}
      {dot ? <Rect x={u * 2 + u * 0.28} y={u * 0.28} width={u * 0.44} height={u * 0.44} rx={u * 0.22} fill={dot} /> : null}
    </Svg>
  );
}

type BProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'inverse';
  big?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  fill?: string;
  onFill?: string;
  quiet?: boolean;
  /** 라벨 아래 작은 보조 설명(예: 스트라이크 / 존에 걸리면) */
  sub?: string;
};
/** 터치 타깃 최소 56dp(권장 48dp 초과). 구단 accent 채움 + 대비 보장 글자색. */
export function Button({ label, onPress, variant = 'primary', big, disabled, accessibilityLabel, accessibilityHint, style, fill, onFill, quiet, sub }: BProps) {
  const th = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const dur = useDur();
  const bg = variant === 'primary' ? (fill ?? th.accent) : variant === 'inverse' ? '#FFFFFF' : variant === 'secondary' ? SURFACE : 'transparent';
  const fg = variant === 'primary' ? (onFill ?? th.onAccent) : variant === 'inverse' ? th.accent : TEXT;
  const anim = (to: number) => Animated.timing(scale, { toValue: to, duration: dur(MOTION.fast), easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPressIn={() => anim(0.97)}
        onPressOut={() => anim(1)}
        onPress={() => {
          if (!quiet) haptic.press();
          onPress();
        }}
        style={[
          styles.btn,
          { backgroundColor: bg, minHeight: big ? (sub ? 72 : 62) : 52, opacity: disabled ? 0.4 : 1 },
          variant === 'secondary' && { borderWidth: 1, borderColor: '#C4BFAE' },
        ]}>
        <T size={big ? 20 : 16} weight="800" color={fg} center>
          {label}
        </T>
        {sub ? (
          <T size={12} weight="600" color={fg} center style={{ opacity: 0.8, marginTop: 2 }}>
            {sub}
          </T>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

export function Chip({ label, selected, onPress, a11y }: { label: string; selected?: boolean; onPress: () => void; a11y?: string }) {
  const th = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[styles.chip, selected && { backgroundColor: th.accent, borderColor: th.accent }]}>
      <T size={15} weight="700" color={selected ? th.onAccent : TEXT}>
        {label}
      </T>
    </Pressable>
  );
}

/** 큰 숫자 카운트업 (모션 줄이기면 즉시 표시) */
export function AnimatedNumber({ value, format, size = 96, color = TEXT, suffix, duration = MOTION.slow * 2 }: { value: number; format?: (n: number) => string; size?: number; color?: string; suffix?: string; duration?: number }) {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return setShown(value);
    v.setValue(0);
    const id = v.addListener(({ value: x }) => setShown(x));
    Animated.timing(v, { toValue: value, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [value, reduce, duration, v]);
  const text = format ? format(shown) : String(Math.round(shown));
  return (
    <T size={size} weight="900" color={color} maxScale={1.2} accessibilityLabel={`${format ? format(value) : value}${suffix ?? ''}`}>
      {text}
      {suffix ? <T size={size * 0.38} weight="900" color={color}>{suffix}</T> : null}
    </T>
  );
}

/** 숫자 패널 */
export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label} ${value}`}>
      <Muted size={13} weight="600">{label}</Muted>
      <T size={28} weight="800" color={color ?? TEXT} maxScale={1.3}>{value}</T>
    </View>
  );
}


/** 화면/카드 등장: 살짝 떠오르며 나타난다(모션 줄이기면 즉시). delay로 순서를 줄 수 있다. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return v.setValue(1);
    const a = Animated.timing(v, { toValue: 1, duration: MOTION.slow + 60, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, delay, reduce]);
  return (
    <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}

/** 누르면 살짝 눌리는 카드형 버튼(목록 행·구단 카드 등). */
export function PressCard({ children, onPress, style, label, hint, selected }: { children: ReactNode; onPress: () => void; style?: StyleProp<ViewStyle>; label: string; hint?: string; selected?: boolean }) {
  const scale = useRef(new Animated.Value(1)).current;
  const dur = useDur();
  const anim = (to: number) => Animated.timing(scale, { toValue: to, duration: dur(MOTION.fast), easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ selected: !!selected }}
        onPressIn={() => anim(0.98)}
        onPressOut={() => anim(1)}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={[styles.pressCard, style]}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** 구단 색 원형 배지(공식 로고 대신 약칭). */
export function TeamBadge({ teamId, size = 40 }: { teamId: string | null | undefined; size?: number }) {
  const th = teamTheme(teamId);
  const txt = teamId ? teamShort(teamId) : '?';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: th.accent, alignItems: 'center', justifyContent: 'center' }}>
      <T size={txt.length > 2 ? size * 0.29 : size * 0.38} weight="800" color={th.onAccent} maxScale={1.1}>
        {txt}
      </T>
    </View>
  );
}

/** 작은 알약 라벨(상태 표시). */
export function Pill({ label, color = TEXT_MUTED, bg = '#EFEDE4' }: { label: string; color?: string; bg?: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: bg }}>
      <T size={12} weight="700" color={color}>
        {label}
      </T>
    </View>
  );
}

/** 섹션 제목 + 오른쪽 보조 문구 */
export function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
      <T size={19} weight="800">
        {title}
      </T>
      {hint ? (
        <Muted size={12} weight="600">
          {hint}
        </Muted>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: SURFACE,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: LINE,
    overflow: 'hidden',
    shadowColor: '#1A2230',
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  pressCard: { backgroundColor: SURFACE, borderRadius: 18, borderWidth: 1, borderColor: LINE, padding: 14, shadowColor: '#1A2230', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  btn: { borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  chip: { minHeight: 44, minWidth: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: '#C4BFAE', backgroundColor: SURFACE, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, backgroundColor: SURFACE, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 14, borderWidth: 1, borderColor: LINE, gap: 2 },
});
