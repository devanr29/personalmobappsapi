import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";

import { Box } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import type { SpacingKey } from "@/theme/tokens";

/** v4 cards are flat. They separate by fill, not shadow:
 *  - plain: surface + hairline (white on the white ground)
 *  - tint: pale blue (stat tiles, grouped info)
 *  - lavender: secondary emphasis
 *  - muted: grey fill (forms, quiet content) */
export type CardVariant = "plain" | "tint" | "lavender" | "muted";

export type CardProps = {
  children: ReactNode;
  padding?: SpacingKey;
  variant?: CardVariant;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, padding = 4, variant = "plain", style }: CardProps) {
  const theme = useTheme();
  const bg = {
    plain: theme.colors.surface,
    tint: theme.colors.tileTint,
    lavender: theme.colors.lavender,
    muted: theme.colors.surfaceMuted,
  }[variant];

  return (
    <Box
      p={padding}
      radius="lg"
      bg={bg}
      style={[
        { borderCurve: "continuous" },
        variant === "plain" && { borderWidth: 1, borderColor: theme.colors.divider },
        style,
      ]}
    >
      {children}
    </Box>
  );
}
