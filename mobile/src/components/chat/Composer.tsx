import type { Icon } from "phosphor-react-native";
import { PaperPlaneRight } from "phosphor-react-native";
import { ScrollView, TextInput } from "react-native";

import { QuickChip } from "./QuickChip";
import { GlassSurface } from "@/components/GlassSurface";
import { PressableScale } from "@/theme/motion";
import { HStack, Stack } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export type ComposerProps = {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  quickChips: { label: string; message: string; IconComponent?: Icon }[];
  onQuickChip: (message: string) => void;
  maxLength?: number;
};

export function Composer({ value, onChangeText, onSend, quickChips, onQuickChip, maxLength }: ComposerProps) {
  const theme = useTheme();
  const canSend = value.trim().length > 0;

  return (
    <GlassSurface style={{ borderTopWidth: 1, borderTopColor: theme.colors.divider }}>
      <Stack py={3} gap={3}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: theme.spacing[5], gap: theme.spacing[2] }}>
          {quickChips.map((chip) => (
            <QuickChip key={chip.label} label={chip.label} IconComponent={chip.IconComponent} onPress={() => onQuickChip(chip.message)} />
          ))}
        </ScrollView>

        <HStack align="flex-end" gap={2} px={5}>
          <HStack
            flex={1}
            align="center"
            gap={2}
            py={3}
            px={5}
            radius="lg"
            bg={theme.colors.surfaceMuted}
            style={{ minHeight: 48 }}
          >
            <TextInput
              value={value}
              onChangeText={onChangeText}
              placeholder="Type a message…"
              placeholderTextColor={theme.colors.neutral[500]}
              style={{ flex: 1, ...theme.type.body, color: theme.colors.text, padding: theme.spacing[0] }}
              multiline
              maxLength={maxLength}
              accessibilityLabel="Message input"
            />
          </HStack>

          <PressableScale
            onPress={onSend}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            style={{
              width: 48,
              height: 48,
              borderRadius: theme.radius.full,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: canSend ? theme.colors.highlight : theme.colors.surfaceMuted,
            }}
          >
            <PaperPlaneRight size={20} weight="fill" color={canSend ? theme.colors.onHighlight : theme.colors.neutral[600]} />
          </PressableScale>
        </HStack>
      </Stack>
    </GlassSurface>
  );
}
