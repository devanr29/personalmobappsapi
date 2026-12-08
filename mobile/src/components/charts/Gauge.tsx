// Half-arc gauge (the reference's "576 points" card). One ratio, shown as a
// 180° sweep. On a value change it animates from the old value to the new one
// (state indication: 600ms ease-in-out). On mount it appears at its value,
// because sweeping up from 0 on every open would briefly show a wrong number.
// Under Reduce Motion it jumps.
import { useEffect, useState, type ReactNode } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Animated, { ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { clamp01 } from "./geometry";
import { easing } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeProvider";

const AnimatedPath = Animated.createAnimatedComponent(Path);

export interface GaugeProps {
  /** 0..1, clamped. */
  value: number;
  color?: string;
  trackColor?: string;
  thickness?: number;
  /** Centered under the arc: usually a big number + caption. */
  children?: ReactNode;
  accessibilityLabel?: string;
}

export function Gauge({ value, color, trackColor, thickness = 14, children, accessibilityLabel }: GaugeProps) {
  const theme = useTheme();
  const [w, setW] = useState(0);
  const target = clamp01(value);
  const progress = useSharedValue(target);

  useEffect(() => {
    progress.set(withTiming(target, { duration: theme.motion.duration.deliberate, easing: easing.inOut, reduceMotion: ReduceMotion.System }));
  }, [target, progress, theme.motion.duration.deliberate]);

  const r = Math.max(0, w / 2 - thickness / 2);
  const cy = r + thickness / 2;
  const d = `M ${thickness / 2} ${cy} A ${r} ${r} 0 0 1 ${w - thickness / 2} ${cy}`;
  const length = Math.PI * r;

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - progress.get()) }));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
    >
      {w > 0 ? (
        <Svg width={w} height={cy + thickness / 2}>
          <Path d={d} stroke={trackColor ?? theme.colors.tileTint} strokeWidth={thickness} strokeLinecap="round" fill="none" />
          <AnimatedPath
            d={d}
            stroke={color ?? theme.colors.accent}
            strokeWidth={thickness}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${length} ${length}`}
            animatedProps={animatedProps}
          />
        </Svg>
      ) : (
        <View style={{ aspectRatio: 2 }} />
      )}
      {children ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}
