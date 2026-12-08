import { ChartLineUp, MoonStars } from "phosphor-react-native";
import { useCallback } from "react";
import Animated from "react-native-reanimated";

import { AnimatedCurrency } from "@/components/AnimatedCurrency";
import { Card } from "@/components/Card";
import { Skeleton } from "@/components/Skeleton";
import { getInsights, listAlerts } from "@/features/budget/api";
import type { Alert, BudgetForecast } from "@/features/budget/types";
import { useResource } from "@/hooks/useResource";
import { useEntrance } from "@/theme/motion";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { formatRupiah } from "@/utils/currency";
import { formatShortDateTime, parseNaiveDateTime } from "@/utils/date";

type Resource = { forecast: BudgetForecast | null; daysLeft: number; checkin: Alert | null };

// The latest check-in is somewhere in the recent inbox; 30 covers a day of other alerts.
const ALERT_SCAN = 30;

/** Advisor view's top: last night's check-in and the payday forecast. */
export function AdvisorPanel({ revision }: { revision: number }) {
  const theme = useTheme();
  const fetcher = useCallback(async (): Promise<Resource> => {
    const [insights, alerts] = await Promise.all([getInsights(), listAlerts(false, ALERT_SCAN)]);
    return {
      forecast: insights?.forecast ?? null,
      daysLeft: insights?.period.daysLeft ?? 0,
      checkin: alerts.items.find((a) => a.kind === "daily_checkin") ?? null,
    };
  }, []);
  const { data, loading, error } = useResource<Resource>(fetcher, "Couldn't load the advisor.", revision);

  if (error) return null;
  if (loading && !data) {
    return (
      <Stack gap={4}>
        <Skeleton height={110} radius={theme.radius.md} />
        <Skeleton height={150} radius={theme.radius.md} />
      </Stack>
    );
  }
  if (!data) return null;
  return (
    <Stack gap={4}>
      <CheckinCard checkin={data.checkin} />
      {data.forecast ? <ForecastCard forecast={data.forecast} daysLeft={data.daysLeft} /> : null}
    </Stack>
  );
}

function CheckinCard({ checkin }: { checkin: Alert | null }) {
  const theme = useTheme();
  const entrance = useEntrance(0);
  const sent = checkin ? parseNaiveDateTime(checkin.sentAt) ?? new Date(checkin.sentAt) : null;
  return (
    <Animated.View style={entrance}>
      <Card>
        <Stack gap={2}>
          <HStack align="center" justify="space-between">
            <HStack align="center" gap={2}>
              <MoonStars size={16} weight="fill" color={theme.colors.accent} />
              <Text variant="heading">Nightly check-in</Text>
            </HStack>
            {sent ? (
              <Text variant="caption" tone="faint">
                {formatShortDateTime(sent)}
              </Text>
            ) : null}
          </HStack>
          <Text variant="body" tone={checkin ? "primary" : "muted"}>
            {checkin ? checkin.body : "Your first check-in arrives tonight at 23:59, right after a Wallet sync."}
          </Text>
        </Stack>
      </Card>
    </Animated.View>
  );
}

function ForecastCard({ forecast, daysLeft }: { forecast: BudgetForecast; daysLeft: number }) {
  const theme = useTheme();
  const entrance = useEntrance(1);
  const short = forecast.projectedEndBalance < 0;
  const { recent, usual } = forecast.rates;
  const range = (n: number) => (n < 0 ? `${formatRupiah(-n)} short` : `${formatRupiah(n)} spare`);

  return (
    <Animated.View style={entrance}>
      <Card>
        <Stack gap={3}>
          <HStack align="center" gap={2}>
            <ChartLineUp size={16} weight="bold" color={theme.colors.accent} />
            <Text variant="heading">Payday forecast</Text>
          </HStack>
          <HStack align="baseline" gap={1.5} wrap>
            <AnimatedCurrency value={Math.abs(forecast.projectedEndBalance)} variant="display" tone={short ? "negative" : "positive"} />
            <Text variant="body" tone="muted">
              {short ? "short" : "to spare"}
            </Text>
          </HStack>
          <Text variant="label" tone="secondary">
            If everyday spending stays near {formatRupiah(forecast.dailyRate)}/day
            {daysLeft > 0 ? ` for the ${daysLeft} day${daysLeft === 1 ? "" : "s"} left.` : " until payday."}
          </Text>
          <Stack gap={1}>
            <Row label="Likely range" value={`${range(forecast.projectedEndBalanceLow)} → ${range(forecast.projectedEndBalanceHigh)}`} />
            {recent != null ? <Row label="Last 7 days" value={`${formatRupiah(recent)}/day`} /> : null}
            <Row label="This period" value={`${formatRupiah(forecast.rates.period)}/day`} />
            {usual != null ? <Row label={`Usual (${forecast.pastPeriods} period${forecast.pastPeriods === 1 ? "" : "s"})`} value={`${formatRupiah(usual)}/day`} /> : null}
            {forecast.savingsRate != null ? (
              <Row
                label="Saved from income"
                value={`${Math.round(forecast.savingsRate * 100)}%`}
                tone={forecast.savingsRate < 0 ? "negative" : "primary"}
              />
            ) : null}
          </Stack>
          <Text variant="caption" tone="faint">
            Bills and fixed costs are counted separately, so they don&rsquo;t inflate the daily rate.
          </Text>
        </Stack>
      </Card>
    </Animated.View>
  );
}

function Row({ label, value, tone = "primary" }: { label: string; value: string; tone?: "primary" | "negative" }) {
  return (
    <HStack justify="space-between" align="flex-start" gap={2}>
      <Text variant="caption" tone="muted" style={{ flexShrink: 0 }}>
        {label}
      </Text>
      <Text variant="caption" tone={tone} numeric align="right" style={{ flexShrink: 1 }}>
        {value}
      </Text>
    </HStack>
  );
}
