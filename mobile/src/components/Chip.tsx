import { useEffect, useState } from "react";
import { ScrollView, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { easing, fireHaptic, PressableScale } from "@/theme/motion";
import { Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import type { SpacingKey } from "@/theme/tokens";

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** A standalone pill chip. Selected = lime fill + ink text, otherwise a grey fill. */
export function Chip({ label, selected, onPress, style }: ChipProps) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic={onPress ? "selection" : undefined}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={[
        {
          minHeight: 36,
          justifyContent: "center",
          paddingHorizontal: theme.spacing[4],
          borderRadius: theme.radius.pill,
          backgroundColor: selected ? theme.colors.highlight : theme.colors.surfaceMuted,
        },
        style,
      ]}
    >
      <Text variant="label" style={{ color: selected ? theme.colors.onHighlight : theme.colors.neutral[400], fontFamily: theme.fontFamily.medium }}>
        {label}
      </Text>
    </PressableScale>
  );
}

export type ChipGroupProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** "scroll" for filters that can overflow (Home), "fill" for an equal-width segmented control (Budget views). */
  layout?: "scroll" | "fill";
  accessibilityLabel?: string;
  /** Scroll layout: horizontal content inset. Set it to the screen padding when the row bleeds edge to edge. */
  edgePadding?: SpacingKey;
  style?: StyleProp<ViewStyle>;
};

type Frame = { x: number; width: number };

/**
 * Single-select chip row with one lime pill that slides to the selected chip.
 * The pill is absolutely positioned and childless, so animating its width
 * re-lays-out nothing else. Runs tens of times a day → 180ms ease-out, under the
 * 200ms ceiling. Reduce Motion: the pill jumps.
 */
export function ChipGroup<T extends string>({ options, value, onChange, layout = "scroll", accessibilityLabel, edgePadding = 0, style }: ChipGroupProps<T>) {
  const theme = useTheme();
  const [frames, setFrames] = useState<Record<string, Frame>>({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const shown = useSharedValue(0);

  const target = frames[value];
  useEffect(() => {
    if (!target) return;
    const cfg = { duration: theme.motion.duration.chip, easing: easing.out, reduceMotion: ReduceMotion.System };
    if (shown.value === 0) {
      // First placement: no slide in from 0.
      x.value = target.x;
      w.value = target.width;
      shown.value = 1;
    } else {
      x.value = withTiming(target.x, cfg);
      w.value = withTiming(target.width, cfg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.x, target?.width]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: shown.value,
    width: w.value,
    transform: [{ translateX: x.value }],
  }));

  const onLayout = (key: string) => (e: LayoutChangeEvent) => {
    const { x: fx, width } = e.nativeEvent.layout;
    setFrames((prev) => (prev[key]?.x === fx && prev[key]?.width === width ? prev : { ...prev, [key]: { x: fx, width } }));
  };

  const row = (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        { flexDirection: "row", gap: theme.spacing[2] },
        layout === "fill" && { backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.pill, padding: theme.spacing[1], gap: theme.spacing[0] },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            left: 0,
            top: layout === "fill" ? theme.spacing[1] : 0,
            bottom: layout === "fill" ? theme.spacing[1] : 0,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.highlight,
          },
          pillStyle,
        ]}
      />
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <PressableScale
            key={o.value}
            onLayout={onLayout(o.value)}
            onPress={() => {
              if (selected) return;
              fireHaptic("selection");
              onChange(o.value);
            }}
            hitSlop={4}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            style={[
              {
                minHeight: 36,
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: theme.spacing[4],
                borderRadius: theme.radius.pill,
                // Unselected chips carry their own grey fill in the scroll layout. The pill paints the selected one.
                backgroundColor: layout === "scroll" && !selected ? theme.colors.surfaceMuted : "transparent",
              },
              layout === "fill" && { flex: 1 },
            ]}
          >
            <Text
              variant="label"
              style={{
                color: selected ? theme.colors.onHighlight : theme.colors.neutral[400],
                fontFamily: theme.fontFamily.medium,
              }}
            >
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );

  if (layout === "fill") return <View style={style}>{row}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={style}
      contentContainerStyle={{ paddingHorizontal: theme.spacing[edgePadding] }}
    >
      {row}
    </ScrollView>
  );
}
