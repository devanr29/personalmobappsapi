import { useLocalSearchParams, useRouter } from "expo-router";
import { Alarm, BookOpenText, Newspaper, Plus, Sparkle, Wallet } from "phosphor-react-native";
import { useEffect, useRef } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { GlassSurface } from "@/components/GlassSurface";
import { ChatBubble } from "@/components/chat/ChatBubble";
import { Composer } from "@/components/chat/Composer";
import { TypingIndicator } from "@/components/chat/TypingIndicator";
import { useChat } from "@/hooks/useChat";
import { AnimatedListItem } from "@/theme/motion";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

const QUICK_CHIPS = [
  { label: "Task", message: "add task ", IconComponent: Plus },
  { label: "Reminder", message: "remind me to ", IconComponent: Alarm },
  { label: "Budget", message: "budget", IconComponent: Wallet },
  { label: "News", message: "news", IconComponent: Newspaper },
  { label: "Verse", message: "give me a quran verse", IconComponent: BookOpenText },
];

export default function ChatScreen() {
  const theme = useTheme();
  const { messages, draft, setDraft, isAssistantTyping, sendMessage, newChat } = useChat();
  const scrollRef = useRef<ScrollView>(null);
  const router = useRouter();
  const { verse } = useLocalSearchParams<{ verse?: string }>();

  // Home's Verse card and the verse push open chat with ?verse=2:255. Each
  // verse starts a fresh chat: reset first (awaited, so the server reset
  // can't wipe the verse turn saved right after), then send it once and
  // clear the param so revisiting the tab doesn't send it again (tabs stay
  // mounted, so tapping the card a second time sets it afresh).
  useEffect(() => {
    if (!verse) return;
    router.setParams({ verse: undefined });
    newChat().then(() => sendMessage(`quran ${verse}`));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verse]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        <GlassSurface style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.divider }}>
          <HStack align="center" gap={3} py={3} px={5}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: theme.radius.full,
                backgroundColor: theme.colors.highlight,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Sparkle size={18} weight="fill" color={theme.colors.onHighlight} />
            </View>
            <Stack flex={1}>
              <Text variant="heading">Nocturne</Text>
              <HStack align="center" gap={1}>
                <View style={{ width: 6, height: 6, borderRadius: theme.radius.full, backgroundColor: theme.colors.positive }} />
                <Text variant="caption" tone="muted">
                  Online
                </Text>
              </HStack>
            </Stack>
            <Button title="New chat" size="sm" variant="secondary" accessibilityLabel="Start a new chat" onPress={newChat} />
          </HStack>
        </GlassSurface>

        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: theme.spacing[5], paddingTop: theme.spacing[4], gap: theme.spacing[3], flexGrow: 1 }}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {messages.length === 0 && !isAssistantTyping ? (
            <Stack flex={1} justify="center" gap={2}>
              <Text variant="display">How can I{"\n"}help today?</Text>
              <Text variant="body" tone="muted">
                Add a task, set a reminder, check your budget, or just ask. Shortcuts are below.
              </Text>
            </Stack>
          ) : (
            <>
              <Text variant="caption" tone="faint" align="center">
                Today
              </Text>
              {messages.map((message) => (
                <AnimatedListItem key={message.id} index={0}>
                  <ChatBubble message={message} />
                </AnimatedListItem>
              ))}
              {isAssistantTyping ? <TypingIndicator /> : null}
            </>
          )}
        </ScrollView>

        <Composer
          value={draft}
          onChangeText={setDraft}
          onSend={() => sendMessage()}
          quickChips={QUICK_CHIPS}
          onQuickChip={(message) => sendMessage(message)}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
