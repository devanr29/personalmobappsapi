import type { Icon } from "phosphor-react-native";
import type { StyleProp, ViewStyle } from "react-native";

import { PressableScale } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeProvider";

export type IconButtonVariant = "outline" | "highlight" | "brand" | "ink" | "muted";

export type IconButtonProps = {
  IconComponent: Icon;
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: IconButtonVariant;
  /** Visual diameter. The touch target is always at least 44 (hitSlop makes up the difference). */
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Round icon button: outline (back, bell), lime highlight (arrow, plus; also
 *  the corner button on blue hero cards), brand, ink or muted fill. */
export function IconButton({ IconComponent, accessibilityLabel, onPress, variant = "outline", size = 40, disabled, style }: IconButtonProps) {
  const theme = useTheme();
  const c = theme.colors;
  const { bg, fg, border } = {
    outline: { bg: "transparent", fg: c.text, border: c.neutral[800] },
    highlight: { bg: c.highlight, fg: c.onHighlight, border: undefined },
    brand: { bg: c.accent, fg: c.onAccent, border: undefined },
    ink: { bg: c.ink, fg: c.onInk, border: undefined },
    muted: { bg: c.surfaceMuted, fg: c.text, border: undefined },
  }[variant];
  const slop = Math.max(0, Math.ceil((44 - size) / 2));

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      hitSlop={slop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        {
          width: size,
          height: size,
          borderRadius: theme.radius.full,
          backgroundColor: bg,
          borderWidth: border ? 1 : 0,
          borderColor: border,
          alignItems: "center",
          justifyContent: "center",
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      <IconComponent size={Math.round(size * 0.45)} color={fg} weight={variant === "outline" || variant === "muted" ? "regular" : "bold"} />
    </PressableScale>
  );
}
