import { CalendarBlank, CheckCircle, Info, WarningCircle, XCircle, type Icon } from "phosphor-react-native";
import { ScrollView, View } from "react-native";

import type { BudgetSnapshot, BudgetStatusLevel } from "@/api/types";
import { AnimatedCurrency } from "@/components/AnimatedCurrency";
import { Card } from "@/components/Card";
import { Gauge, clamp01 } from "@/components/charts";
import { HeroCard } from "@/components/HeroCard";
import type { TodayCard } from "@/features/budget/types";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { formatRupiah, formatRupiahCompact } from "@/utils/currency";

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

/** The Today view's top: the number checked daily (blue hero), the period at a
 *  glance (a sideways row of stat tiles), and today's spend as a gauge. */
export function TodayHero({ today, summary }: { today: TodayCard | null; summary: BudgetSnapshot }) {
  const theme = useTheme();
  const isOver = today ? today.remainingToday < 0 : false;

  const tiles: { label: string; value: string; tone?: "negative" }[] = [
    { label: "Per day from tomorrow", value: formatRupiahCompact(summary.dailyBudget), tone: summary.dailyBudget < 0 ? "negative" : undefined },
    { label: "Days to payday", value: String(summary.daysToPayday) },
    { label: "Free this period", value: formatRupiahCompact(summary.free), tone: summary.free < 0 ? "negative" : undefined },
    { label: "Still owed", value: formatRupiahCompact(summary.deductions) },
  ];

  return (
    <Stack gap={6}>
      {today ? (
        <HeroCard
          label={isOver ? "Over today’s budget" : "Left to spend today"}
          value={<AnimatedCurrency value={Math.abs(today.remainingToday)} variant="display" style={{ color: theme.colors.onAccent }} />}
          sub={`Spent ${formatRupiah(today.spend)} of ${formatRupiah(today.allowance)}`}
        />
      ) : (
        <HeroCard
          label="Per day until payday"
          value={<AnimatedCurrency value={summary.dailyBudget} variant="display" style={{ color: theme.colors.onAccent }} />}
          sub={`${summary.daysToPayday} days to go`}
        />
      )}

      <Stack gap={4}>
        <Text variant="title">Overview</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={TILE_WIDTH + theme.spacing[3]}
          decelerationRate="fast"
          style={{ marginHorizontal: -theme.spacing[5] }}
          contentContainerStyle={{ paddingHorizontal: theme.spacing[5], gap: theme.spacing[3] }}
        >
          {tiles.map((t) => (
            <Card key={t.label} variant="tint" style={{ width: TILE_WIDTH }}>
              <Stack gap={1}>
                <Text variant="bigNumber" numeric tone={t.tone ?? "primary"} numberOfLines={1} adjustsFontSizeToFit>
                  {t.value}
                </Text>
                <Text variant="label" tone="muted">
                  {t.label}
                </Text>
              </Stack>
            </Card>
          ))}
        </ScrollView>
      </Stack>

      {today && today.allowance > 0 ? <TodayGauge today={today} status={summary.statusLevel} /> : null}
    </Stack>
  );
}

const TILE_WIDTH = 148;

function TodayGauge({ today, status }: { today: TodayCard; status: BudgetStatusLevel }) {
  const theme = useTheme();
  const ratio = today.spend / today.allowance;
  const over = ratio > 1;
  const StatusIcon = STATUS_ICON[status];
  const statusColor = theme.status[status];

  return (
    <Card>
      <Stack gap={4}>
        <HStack align="center" justify="space-between">
          <Text variant="cardTitle">Today&rsquo;s spending</Text>
          <HStack
            align="center"
            gap={1}
            px={2}
            py={0.5}
            radius="pill"
            bg={theme.colors.surfaceMuted}
            accessibilityLabel={`Budget status: ${STATUS_LABEL[status]}`}
          >
            <StatusIcon size={12} weight="fill" color={statusColor} />
            <Text variant="caption" tone="secondary">
              {STATUS_LABEL[status]}
            </Text>
          </HStack>
        </HStack>
        <View style={{ paddingHorizontal: theme.spacing[6] }}>
          <Gauge
            value={clamp01(ratio)}
            color={over ? theme.status.short : theme.colors.accent}
            accessibilityLabel={`Spent ${Math.round(ratio * 100)} percent of today's allowance`}
          >
            <Text variant="display" numeric>
              {Math.round(ratio * 100)}%
            </Text>
            <Text variant="meta" tone="muted">
              of today&rsquo;s allowance
            </Text>
          </Gauge>
        </View>
        {today.nextBill ? (
          <HStack align="center" gap={1.5} px={3} py={2} radius="pill" bg={theme.colors.surfaceMuted}>
            <CalendarBlank size={14} color={theme.colors.neutral[400]} />
            <Text variant="meta" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>
              {today.nextBill.name} ({formatRupiah(today.nextBill.amount)}){" "}
              {today.nextBill.daysUntil === 0 ? "due today" : `due in ${today.nextBill.daysUntil} day${today.nextBill.daysUntil === 1 ? "" : "s"}`}
            </Text>
          </HStack>
        ) : null}
      </Stack>
    </Card>
  );
}
