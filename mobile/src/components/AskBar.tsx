import { Sparkle } from "phosphor-react-native";

import { PressableScale } from "@/theme/motion";
import { HStack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export type AskBarProps = {
  onPress: () => void;
  label?: string;
};

/** The reference's full-width ink CTA pill ("+ Create new task"), used as the entry to chat. */
export function AskBar({ onPress, label = "Ask Nocturne" }: AskBarProps) {
  const theme = useTheme();

  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <HStack align="center" justify="center" gap={2} radius="pill" bg={theme.colors.ink} style={{ minHeight: 52 }}>
        <Sparkle size={18} weight="fill" color={theme.colors.highlight} />
        <Text variant="bodyStrong" style={{ color: theme.colors.onInk }}>
          {label}
        </Text>
      </HStack>
    </PressableScale>
  );
}
