import { ArrowUpRight, type Icon } from "phosphor-react-native";
import type { ReactNode } from "react";

import { Card, type CardVariant } from "./Card";
import { IconButton } from "./IconButton";
import { Box, HStack, Stack, Text, type Tone } from "@/theme/primitives";
import type { Theme } from "@/theme/ThemeProvider";
import { useTheme } from "@/theme/ThemeProvider";

export type StatCardProps = {
  IconComponent?: Icon;
  value: string;
  valueVariant?: keyof Theme["type"];
  valueTone?: Tone;
  label: string;
  /** Optional chart slot (Meter/Sparkline). */
  trend?: ReactNode;
  /** Kept for API compatibility: an index into theme.tile that picks the fill. */
  tileIndex?: number;
  /** Fill. Defaults to tint, or follows tileIndex when given. */
  variant?: CardVariant;
  /** Shows the reference's lime corner arrow, and makes the tile pressable. */
  onPress?: () => void;
};

const TILE_VARIANTS: CardVariant[] = ["tint", "lavender", "plain"];

/** The reference's stat tile: a muted label up top, a big regular-weight number,
 *  an optional icon or arrow in the corner. */
export function StatCard({ IconComponent, value, valueVariant = "bigNumber", valueTone = "primary", label, trend, tileIndex, variant, onPress }: StatCardProps) {
  const theme = useTheme();
  const resolved = variant ?? (tileIndex !== undefined ? TILE_VARIANTS[tileIndex % TILE_VARIANTS.length] : "tint");

  return (
    <Card variant={resolved} style={{ flex: 1 }}>
      <Stack gap={3}>
        <HStack align="flex-start" justify="space-between" gap={2}>
          <Text variant="label" tone="muted" numberOfLines={2} style={{ flex: 1 }}>
            {label}
          </Text>
          {onPress ? (
            <IconButton IconComponent={ArrowUpRight} accessibilityLabel={`Open ${label}`} onPress={onPress} variant="highlight" size={28} />
          ) : IconComponent ? (
            <Box radius="full" bg={theme.colors.surface} align="center" justify="center" style={{ width: 28, height: 28 }}>
              <IconComponent size={15} color={theme.colors.text} />
            </Box>
          ) : null}
        </HStack>
        <Text variant={valueVariant} tone={valueTone} numeric numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        {trend}
      </Stack>
    </Card>
  );
}
