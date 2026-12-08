import { useRouter, type Href } from "expo-router";
import { ArrowsClockwise, Bell, CaretRight, Gear, Target, UserCircle, type Icon } from "phosphor-react-native";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Card } from "@/components/Card";
import { ScreenHeader } from "@/components/ScreenHeader";
import { PressableScale } from "@/theme/motion";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

const ROWS: { href: Href; label: string; hint: string; IconComponent: Icon }[] = [
  { href: "/budget/profile", label: "Financial profile", hint: "Income, emergency fund, debts, investments", IconComponent: UserCircle },
  { href: "/budget/sync", label: "Wallet sync", hint: "Status, preview and manual pull", IconComponent: ArrowsClockwise },
  { href: "/budget/alerts", label: "Alerts", hint: "Daily check-in, over-budget, weekly digest", IconComponent: Bell },
  { href: "/budget/goals", label: "Goals", hint: "Savings goals and contributions", IconComponent: Target },
  { href: "/budget/setup", label: "Setup", hint: "Wallets, payday and categories", IconComponent: Gear },
];

export default function BudgetSettingsScreen() {
  const theme = useTheme();
  const router = useRouter();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScreenHeader title="Budget settings" />
      <ScrollView contentContainerStyle={{ padding: theme.spacing[4] }}>
        <Card padding={0}>
          {ROWS.map((row, i) => (
            <View key={row.label}>
              {i > 0 ? <View style={{ height: 1, backgroundColor: theme.colors.divider, marginLeft: theme.spacing[4] }} /> : null}
              <PressableScale onPress={() => router.push(row.href)} accessibilityRole="button" accessibilityLabel={row.label}>
                <HStack align="center" gap={3} px={4} py={3}>
                  <row.IconComponent size={20} color={theme.colors.accent} />
                  <Stack flex={1} gap={0.5}>
                    <Text variant="body">{row.label}</Text>
                    <Text variant="caption" tone="faint">
                      {row.hint}
                    </Text>
                  </Stack>
                  <CaretRight size={16} color={theme.colors.neutral[500]} />
                </HStack>
              </PressableScale>
            </View>
          ))}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
