import { ArrowUpRight } from "phosphor-react-native";
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { IconButton } from "./IconButton";
import { Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export type HeroCardProps = {
  label: string;
  /** Usually a big number: a <Text variant="hero" numeric> or an AnimatedCurrency. */
  value: ReactNode;
  sub?: string;
  onPress?: () => void;
  /** "done" swaps the blue for lime. It's the rare celebration state (e.g. all tasks done). */
  tone?: "brand" | "done";
  style?: StyleProp<ViewStyle>;
};

const MIN_HEIGHT = 168;

/** The reference's blue hero card: label, a big number, a sub-label, a lime corner
 *  arrow, and two large decorative circles bleeding off the edges. */
export function HeroCard({ label, value, sub, onPress, tone = "brand", style }: HeroCardProps) {
  const theme = useTheme();
  const done = tone === "done";
  const bg = done ? theme.colors.highlight : theme.colors.accent;
  const fg = done ? theme.colors.onHighlight : theme.colors.onAccent;

  return (
    <View
      style={[
        { minHeight: MIN_HEIGHT, borderRadius: theme.radius.lg, borderCurve: "continuous", backgroundColor: bg, overflow: "hidden" },
        style,
      ]}
    >
      {/* Decoration only: hidden from screen readers. */}
      <Svg
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: "70%" }}
        viewBox="0 0 200 170"
        preserveAspectRatio="xMaxYMid slice"
      >
        <Circle cx={170} cy={-10} r={78} fill={fg} fillOpacity={0.07} />
        <Circle cx={120} cy={185} r={70} fill={fg} fillOpacity={0.09} />
      </Svg>
      <Stack p={5} gap={1} flex={1} justify="space-between">
        <Text variant="label" style={{ color: fg, opacity: 0.85, paddingRight: theme.spacing[12] }}>
          {label}
        </Text>
        <Stack gap={0.5}>
          {typeof value === "string" ? (
            <Text variant="hero" numeric style={{ color: fg }}>
              {value}
            </Text>
          ) : (
            value
          )}
          {sub ? (
            <Text variant="label" style={{ color: fg, opacity: 0.85 }}>
              {sub}
            </Text>
          ) : null}
        </Stack>
      </Stack>
      {onPress ? (
        <IconButton
          IconComponent={ArrowUpRight}
          accessibilityLabel={`Open ${label}`}
          onPress={onPress}
          variant={done ? "ink" : "highlight"}
          size={32}
          style={{ position: "absolute", top: theme.spacing[4], right: theme.spacing[4] }}
        />
      ) : null}
    </View>
  );
}
