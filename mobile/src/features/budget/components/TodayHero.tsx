import { CalendarBlank, CheckCircle, Info, Sun, WarningCircle, XCircle, type Icon } from "phosphor-react-native";
import { View } from "react-native";

import type { BudgetSnapshot, BudgetStatusLevel } from "@/api/types";
import { AnimatedCurrency } from "@/components/AnimatedCurrency";
import { Card } from "@/components/Card";
import { Meter, clamp01 } from "@/components/charts";
import type { TodayCard } from "@/features/budget/types";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { formatRupiah } from "@/utils/currency";

const STATUS_ICON: Record<BudgetStatusLevel, Icon> = {
  comfortable: CheckCircle,
  manageable: Info,
  tight: WarningCircle,
  short: XCircle,
};

const STATUS_LABEL: Record<BudgetStatusLevel, string> = {
  comfortable: "Comfortable",
  manageable: "Manageable",
  tight: "Tight",
  short: "Short",
};

/** The one number checked daily: what's left to spend today, then the
 *  daily budget from tomorrow to payday. Replaces the separate Today and
 *  daily-budget cards, which repeated each other. */
export function TodayHero({ today, summary }: { today: TodayCard | null; summary: BudgetSnapshot }) {
  const theme = useTheme();
  const StatusIcon = STATUS_ICON[summary.statusLevel];
  const statusColor = theme.status[summary.statusLevel];
  const isOver = today ? today.remainingToday < 0 : false;
  const progress = today && today.allowance > 0 ? clamp01(today.spend / today.allowance) : 0;

  return (
    <Card>
      <Stack gap={3}>
        <HStack align="center" justify="space-between">
          <HStack align="center" gap={1.5}>
            <Sun size={16} color={theme.colors.accent} weight="fill" />
            <Text variant="label" tone="secondary">
              Today
            </Text>
          </HStack>
          <HStack
            align="center"
            gap={1}
            px={2}
            py={0.5}
            radius="pill"
            style={{ borderWidth: 1, borderColor: statusColor }}
            accessibilityLabel={`Budget status: ${STATUS_LABEL[summary.statusLevel]}`}
          >
            <StatusIcon size={12} weight="fill" color={statusColor} />
            <Text variant="caption" style={{ color: statusColor }}>
              {STATUS_LABEL[summary.statusLevel]}
            </Text>
          </HStack>
        </HStack>

        {today ? (
          <>
            <Stack gap={0.5}>
              <HStack align="baseline" gap={1.5} wrap>
                <AnimatedCurrency value={Math.abs(today.remainingToday)} variant="display" tone={isOver ? "negative" : "primary"} />
                <Text variant="body" tone="muted">
                  {isOver ? "over" : "left"}
                </Text>
              </HStack>
              <Text variant="caption" tone="muted" numeric>
                Spent {formatRupiah(today.spend)} of today&rsquo;s {formatRupiah(today.allowance)}
              </Text>
            </Stack>
            <Meter value={progress} color={isOver ? theme.status.short : theme.colors.accent} />
          </>
        ) : null}

        <View style={{ height: 1, backgroundColor: theme.colors.divider }} />

        <HStack align="center" justify="space-between" gap={2}>
          <Stack gap={0.5}>
            <Text variant="caption" tone="muted">
              From tomorrow
            </Text>
            <HStack align="baseline" gap={1}>
              <AnimatedCurrency value={summary.dailyBudget} variant="heading" tone={summary.dailyBudget < 0 ? "negative" : "primary"} />
              <Text variant="caption" tone="muted">
                /day
              </Text>
            </HStack>
          </Stack>
          <Stack gap={0.5} align="flex-end">
            <Text variant="caption" tone="muted">
              Until payday
            </Text>
            <Text variant="bodyStrong" numeric>
              {summary.daysToPayday} day{summary.daysToPayday === 1 ? "" : "s"}
            </Text>
          </Stack>
        </HStack>

        {today?.nextBill ? (
          <HStack align="center" gap={1.5}>
            <CalendarBlank size={14} color={theme.colors.neutral[400]} />
            <Text variant="caption" tone="faint" style={{ flex: 1 }}>
              {today.nextBill.name} ({formatRupiah(today.nextBill.amount)}){" "}
              {today.nextBill.daysUntil === 0 ? "due today" : `due in ${today.nextBill.daysUntil} day${today.nextBill.daysUntil === 1 ? "" : "s"}`}
            </Text>
          </HStack>
        ) : null}
      </Stack>
    </Card>
  );
}
