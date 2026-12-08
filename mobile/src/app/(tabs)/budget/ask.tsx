import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { CaretLeft, ChartLineUp, Coins, PiggyBank, Scissors, Sparkle, Trash } from "phosphor-react-native";
import { useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import type { ChatMessage } from "@/api/types";
import { GlassSurface } from "@/components/GlassSurface";
import { ChatBubble } from "@/components/chat/ChatBubble";
import { Composer } from "@/components/chat/Composer";
import { TypingIndicator } from "@/components/chat/TypingIndicator";
import { askBudget, deleteChat } from "@/features/budget/api";
import { AnimatedListItem, PressableScale } from "@/theme/motion";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

const QUICK_CHIPS = [
  { label: "How am I doing?", message: "How am I doing this period?", IconComponent: ChartLineUp },
  { label: "Afford 500k?", message: "Can I afford Rp 500.000 this week?", IconComponent: Coins },
  { label: "What to cut", message: "Where should I cut spending first?", IconComponent: Scissors },
  { label: "Save or invest", message: "Where should I save or invest my spare money?", IconComponent: PiggyBank },
];

// Matches _MAX_QUESTION_CHARS in features/budget/blueprint.py.
const MAX_QUESTION_CHARS = 500;

let nextId = 0;
const id = () => `ask-${Date.now()}-${nextId++}`;

/** Full-screen chat with the budget advisor. The server keeps the conversation (chatId). */
export default function BudgetAskScreen() {
  const theme = useTheme();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [chatId, setChatId] = useState<number | null>(null);

  const send = async (text?: string) => {
    const question = (text ?? draft).trim();
    if (!question || typing) return;
    setDraft("");
    setMessages((prev) => [...prev, { id: id(), role: "user", text: question }]);
    setTyping(true);
    let reply: string;
    try {
      const result = await askBudget(question, chatId);
      if (result?.chatId) setChatId(result.chatId);
      reply = result?.answer ?? "Your budget isn't set up yet, so there's nothing to look at.";
    } catch (err) {
      reply = err instanceof ApiError ? err.message : "Couldn't get an answer. Try again.";
    } finally {
      setTyping(false);
    }
    setMessages((prev) => [...prev, { id: id(), role: "assistant", kind: "text", text: reply, data: null }]);
  };

  const clearChat = () => {
    Alert.alert("Clear this conversation?", "It's deleted from the server too, so the advisor forgets it.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: () => {
          // A failed delete leaves an orphan row only; the screen still starts fresh.
          if (chatId) deleteChat(chatId).catch(() => {});
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setMessages([]);
          setChatId(null);
          setDraft("");
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <GlassSurface style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.divider }}>
          <HStack align="center" gap={3} py={3} px={4}>
            <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}>
              <CaretLeft size={20} color={theme.colors.text} />
            </Pressable>
            <Stack flex={1}>
              <Text variant="cardTitle">Ask your advisor</Text>
              <Text variant="caption" tone="muted">
                Reads your budget, forecast, profile and advice
              </Text>
            </Stack>
            {messages.length > 0 ? (
              <PressableScale onPress={clearChat} disabled={typing} accessibilityRole="button" accessibilityLabel="Clear conversation" hitSlop={8}>
                <HStack align="center" gap={1}>
                  <Trash size={16} color={theme.status.short} />
                  <Text variant="meta" tone="negative" style={{ fontFamily: theme.fontFamily.medium }}>
                    Clear
                  </Text>
                </HStack>
              </PressableScale>
            ) : null}
          </HStack>
        </GlassSurface>

        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: theme.spacing[4], gap: theme.spacing[3], flexGrow: 1 }}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 && !typing ? (
            <Stack flex={1} align="center" justify="center" gap={1.5} px={6}>
              <Sparkle size={22} weight="fill" color={theme.colors.accent} />
              <Text variant="body" tone="muted" align="center">
                Ask about your spending, what you can afford, or where to save and invest. Follow-up questions keep the
                context.
              </Text>
            </Stack>
          ) : (
            <>
              {messages.map((message, i) => (
                <AnimatedListItem key={message.id} index={i % 8}>
                  <ChatBubble message={message} />
                </AnimatedListItem>
              ))}
              {typing ? <TypingIndicator /> : null}
            </>
          )}
        </ScrollView>

        <Composer
          value={draft}
          onChangeText={setDraft}
          onSend={() => send()}
          quickChips={QUICK_CHIPS}
          onQuickChip={(m) => send(m)}
          maxLength={MAX_QUESTION_CHARS}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
