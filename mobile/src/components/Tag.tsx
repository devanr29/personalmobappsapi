import { Box, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export type TagVariant = "solid" | "accent" | "outline" | "highlight";

export type TagProps = {
  label: string;
  variant?: TagVariant;
};

/** Small non-interactive pill label (status, "Now", "All day"). Use Chip for anything tappable. */
export function Tag({ label, variant = "solid" }: TagProps) {
  const theme = useTheme();
  const c = theme.colors;

  const variants: Record<TagVariant, { bg: string; fg: string; borderColor?: string }> = {
    solid: { bg: c.surfaceMuted, fg: c.neutral[300] },
    accent: { bg: c.tileTint, fg: c.accent },
    outline: { bg: "transparent", fg: c.neutral[300], borderColor: c.neutral[800] },
    highlight: { bg: c.highlight, fg: c.onHighlight },
  };
  const v = variants[variant];

  return (
    <Box
      py={0.5}
      px={2}
      radius="pill"
      bg={v.bg}
      style={{ alignSelf: "flex-start", borderWidth: v.borderColor ? 1 : 0, borderColor: v.borderColor }}
    >
      <Text variant="caption" style={{ color: v.fg, fontFamily: theme.fontFamily.medium }}>
        {label}
      </Text>
    </Box>
  );
}
