import { useRouter } from "expo-router";
import { Bell, Brain, Lightbulb, Newspaper, Note } from "phosphor-react-native";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AnimatedCurrency } from "@/components/AnimatedCurrency";
import { AskBar } from "@/components/AskBar";
import { BudgetCard } from "@/components/BudgetCard";
import { Button } from "@/components/Button";
import { ChipGroup } from "@/components/Chip";
import { HeroCard } from "@/components/HeroCard";
import { HeroPager } from "@/components/HeroPager";
import { HomeSkeleton } from "@/components/HomeSkeleton";
import { IconButton } from "@/components/IconButton";
import { ListScreen } from "@/components/ListScreen";
import { QuoteCard } from "@/components/QuoteCard";
import { ReminderStrip } from "@/components/ReminderStrip";
import { ShortcutTile } from "@/components/ShortcutTile";
import { StatCard } from "@/components/StatCard";
import { TaskRow } from "@/components/TaskRow";
import { VerseCard } from "@/components/VerseCard";
import type { HomeResponse } from "@/api/types";
import { useHome } from "@/hooks/useHome";
import { AnimatedListItem, fireHaptic, PressableScale } from "@/theme/motion";
import { Box, HStack, Stack, Text } from "@/theme/primitives";
import { useSettings } from "@/theme/SettingsProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { formatEventTime, formatGreeting, formatLongDate, formatReminderTime } from "@/utils/date";

type Filter = "all" | "tasks" | "money" | "mind";
const FILTERS = [
  { value: "all", label: "All" },
  { value: "tasks", label: "Tasks" },
  { value: "money", label: "Money" },
  { value: "mind", label: "Inspiration" },
] as const;

export default function HomeScreen() {
  const theme = useTheme();
  const { data, loading, error, refetch, completeTaskOptimistic } = useHome();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ListScreen data={data} loading={loading} error={error} refetch={refetch} skeleton={<HomeSkeleton />}>
        {(data) => <HomeContent data={data} onCompleteTask={completeTaskOptimistic} />}
      </ListScreen>
    </SafeAreaView>
  );
}

function HomeContent({ data, onCompleteTask }: { data: HomeResponse; onCompleteTask: (id: string) => void }) {
  const theme = useTheme();
  const router = useRouter();
  const { userName } = useSettings();
  const [filter, setFilter] = useState<Filter>("all");

  const total = data.tasks.length;
  const active = data.tasks.filter((t) => t.status !== "completed").length;
  const done = total - active;
  const allDone = total > 0 && active === 0;

  // Celebrate only on the transition to all-done (the user caused it), not on every open.
  const prevActive = useRef(active);
  useEffect(() => {
    if (prevActive.current > 0 && active === 0 && total > 0) fireHaptic("success");
    prevActive.current = active;
  }, [active, total]);

  const show = (section: Exclude<Filter, "all">) => filter === "all" || filter === section;
  const firstReminder = data.reminders[0] ?? null;
  const budget = data.budgetSummary;
  let i = 0; // stagger index for the cold-start entrance

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      contentContainerStyle={{ padding: theme.spacing[5], paddingTop: theme.spacing[4], paddingBottom: theme.spacing[8], gap: theme.spacing[6] }}
    >
      <AnimatedListItem index={i++}>
        <Stack gap={5}>
          <HStack align="flex-start" gap={3}>
            <Stack flex={1} gap={1}>
              <Text variant="display" accessibilityRole="header">
                {formatGreeting(new Date())},{"\n"}
                {userName}!
              </Text>
              <Text variant="label" tone="muted">
                {formatLongDate(new Date())}
              </Text>
            </Stack>
            <View>
              <IconButton IconComponent={Bell} accessibilityLabel={`Reminders, ${data.reminders.length} today`} onPress={() => router.push("/reminders")} />
              {data.reminders.length > 0 ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    top: 9,
                    right: 10,
                    width: 8,
                    height: 8,
                    borderRadius: theme.radius.full,
                    backgroundColor: theme.colors.highlight,
                    borderWidth: 1.5,
                    borderColor: theme.colors.bg,
                  }}
                />
              ) : null}
            </View>
            <PressableScale onPress={() => router.push("/settings")} accessibilityRole="button" accessibilityLabel="Settings">
              <Box radius="full" bg={theme.colors.lavender} align="center" justify="center" style={{ width: 40, height: 40 }}>
                <Text variant="bodyStrong">{userName.charAt(0).toUpperCase()}</Text>
              </Box>
            </PressableScale>
          </HStack>
          <AskBar onPress={() => router.push("/chat")} />
        </Stack>
      </AnimatedListItem>

      <AnimatedListItem index={i++}>
        <Stack gap={4}>
          <HStack align="center" justify="space-between">
            <Text variant="heading">Today</Text>
            <Button variant="ghost" title="See all" accessibilityLabel="See all tasks" onPress={() => router.push("/tasks")} />
          </HStack>
          <View style={{ marginHorizontal: -theme.spacing[5] }}>
            <ChipGroup options={FILTERS} value={filter} onChange={setFilter} edgePadding={5} accessibilityLabel="Filter today" />
          </View>
          <HeroPager accessibilityLabel="Today at a glance">
            <HeroCard
              label={allDone ? "Everything done today" : "Tasks done today"}
              value={total > 0 ? `${done}/${total}` : "0"}
              sub={allDone ? "Nice work. Enjoy the evening." : total > 0 ? `${active} left to go` : "Nothing planned. Add one from chat."}
              tone={allDone ? "done" : "brand"}
              onPress={() => router.push("/tasks")}
            />
            {budget ? (
              <HeroCard
                label="Safe to spend today"
                value={<AnimatedCurrency value={budget.dailyBudget} variant="display" style={{ color: theme.colors.onAccent }} />}
                sub={`${budget.daysToPayday} days to payday`}
                onPress={() => router.push("/budget")}
              />
            ) : null}
          </HeroPager>
        </Stack>
      </AnimatedListItem>

      {show("tasks") ? (
        <AnimatedListItem index={i++}>
          <HStack gap={3}>
            <StatCard
              variant="lavender"
              label={data.nextEvent ? data.nextEvent.title : "Next event"}
              value={data.nextEvent ? formatEventTime(data.nextEvent.start, data.nextEvent.allDay) : "Free"}
              onPress={() => router.push("/calendar")}
            />
            <StatCard variant="plain" label="Reminders" value={String(data.reminders.length)} onPress={() => router.push("/reminders")} />
          </HStack>
        </AnimatedListItem>
      ) : null}

      {show("tasks") ? (
        <AnimatedListItem index={i++}>
          <Stack gap={4}>
            <HStack align="center" justify="space-between">
              <Text variant="title">Your tasks</Text>
              <Box radius="full" bg={theme.colors.surfaceMuted} align="center" justify="center" style={{ minWidth: 40, height: 40 }} px={3}>
                <Text variant="label" numeric accessibilityLabel={`${active} open tasks`}>
                  {active}
                </Text>
              </Box>
            </HStack>
            {total > 0 ? (
              <Stack gap={4}>
                {data.tasks.map((task) => (
                  <TaskRow key={task.id} title={task.title} completed={task.status === "completed"} onToggle={() => onCompleteTask(task.id)} />
                ))}
              </Stack>
            ) : (
              <Text variant="label" tone="muted">
                No tasks today. Nice.
              </Text>
            )}
            {firstReminder ? (
              <ReminderStrip title={firstReminder.content} timeLabel={formatReminderTime(firstReminder.remindAt)} onPress={() => router.push("/reminders")} />
            ) : null}
          </Stack>
        </AnimatedListItem>
      ) : null}

      {show("money") ? (
        <AnimatedListItem index={i++}>
          <BudgetCard data={budget} onSetup={() => router.push("/budget")} />
        </AnimatedListItem>
      ) : null}

      {show("mind") ? (
        <AnimatedListItem index={i++}>
          <Stack gap={3}>
            <QuoteCard quote={data.quoteOfDay.quote} author={data.quoteOfDay.author} />
            {data.verseOfDay ? (
              <VerseCard
                refLabel={data.verseOfDay.ref}
                surah={data.verseOfDay.surah}
                translation={data.verseOfDay.translation}
                onPress={() => router.push({ pathname: "/chat", params: { verse: data.verseOfDay!.ref } })}
              />
            ) : null}
          </Stack>
        </AnimatedListItem>
      ) : null}

      {filter === "all" ? (
        <AnimatedListItem index={i++}>
          <Stack gap={4}>
            <Text variant="title">Quick access</Text>
            <HStack gap={3}>
              <ShortcutTile IconComponent={Note} label="Notes" tileIndex={0} onPress={() => router.push("/notes")} />
              <ShortcutTile IconComponent={Lightbulb} label="Ideas" tileIndex={1} onPress={() => router.push("/ideas")} />
              <ShortcutTile IconComponent={Newspaper} label="News" tileIndex={2} onPress={() => router.push("/news")} />
              <ShortcutTile IconComponent={Brain} label="Brainstorm" tileIndex={3} onPress={() => router.push("/brainstorm")} />
            </HStack>
          </Stack>
        </AnimatedListItem>
      ) : null}
    </ScrollView>
  );
}
