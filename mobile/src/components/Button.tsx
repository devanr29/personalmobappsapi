import { CaretRight, type Icon } from "phosphor-react-native";
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from "react-native";

import { PressableScale } from "@/theme/motion";
import { HStack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export type ButtonVariant = "primary" | "brand" | "secondary" | "highlight" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  IconComponent?: Icon;
  /** The reference's "Let's get started  (›)" treatment: a lime circle with a chevron at the trailing end. */
  trailingArrow?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Stretch to the parent's width (default for md/lg) */
  block?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const HEIGHT: Record<ButtonSize, number> = { sm: 36, md: 48, lg: 56 };

/** The pill button. primary = ink (the reference's main CTA), brand = blue,
 *  secondary = grey fill, highlight = lime, ghost = underlined text link. */
export function Button({
  title,
  onPress,
  variant = "primary",
  size = "md",
  IconComponent,
  trailingArrow,
  loading,
  disabled,
  block = size !== "sm",
  accessibilityLabel,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const c = theme.colors;
  const { bg, fg } = {
    primary: { bg: c.ink, fg: c.onInk },
    brand: { bg: c.accent, fg: c.onAccent },
    secondary: { bg: c.surfaceMuted, fg: c.text },
    highlight: { bg: c.highlight, fg: c.onHighlight },
    ghost: { bg: "transparent", fg: c.accent },
  }[variant];
  const inactive = disabled || loading;
  const height = HEIGHT[size];

  if (variant === "ghost") {
    return (
      <PressableScale
        onPress={onPress}
        disabled={inactive}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: !!inactive, busy: !!loading }}
        style={[{ alignSelf: "flex-start", opacity: disabled ? 0.4 : 1 }, style]}
      >
        <Text variant="label" style={{ color: fg, textDecorationLine: "underline", fontFamily: theme.fontFamily.medium }}>
          {title}
        </Text>
      </PressableScale>
    );
  }

  return (
    <PressableScale
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={[
        {
          minHeight: height,
          borderRadius: theme.radius.pill,
          backgroundColor: bg,
          justifyContent: "center",
          alignSelf: block ? "stretch" : "flex-start",
          paddingHorizontal: size === "sm" ? theme.spacing[4] : theme.spacing[6],
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      <HStack align="center" justify="center" gap={2}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {IconComponent ? <IconComponent size={size === "sm" ? 16 : 18} color={fg} weight="bold" /> : null}
            <Text variant={size === "sm" ? "label" : "bodyStrong"} style={{ color: fg }}>
              {title}
            </Text>
          </>
        )}
      </HStack>
      {trailingArrow && !loading ? (
        <View
          style={{
            position: "absolute",
            right: 4,
            width: height - 8,
            height: height - 8,
            borderRadius: theme.radius.full,
            backgroundColor: c.highlight,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CaretRight size={18} weight="bold" color={c.onHighlight} />
        </View>
      ) : null}
    </PressableScale>
  );
}
