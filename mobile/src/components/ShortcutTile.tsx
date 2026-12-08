import type { Icon } from "phosphor-react-native";

import { PressableScale } from "@/theme/motion";
import { Box, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export type ShortcutTileProps = {
  IconComponent: Icon;
  label: string;
  onPress?: () => void;
  /** Index into theme.tile (the v4 fills). Omit it for the plain grey tile. */
  tileIndex?: number;
};

export function ShortcutTile({ IconComponent, label, onPress, tileIndex }: ShortcutTileProps) {
  const theme = useTheme();
  const tint = tileIndex !== undefined ? theme.tile[tileIndex % theme.tile.length] : null;

  return (
    <PressableScale
      onPress={onPress}
      style={{ flex: 1, alignItems: "center" }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Stack gap={2} align="center" style={{ width: "100%" }}>
        <Box
          radius="lg"
          bg={tint ? tint.bg : theme.colors.surfaceMuted}
          align="center"
          justify="center"
          style={{ width: "100%", aspectRatio: 1, borderCurve: "continuous" }}
        >
          <IconComponent size={24} color={tint ? tint.fg : theme.colors.text} />
        </Box>
        <Text variant="meta" tone="secondary">
          {label}
        </Text>
      </Stack>
    </PressableScale>
  );
}
