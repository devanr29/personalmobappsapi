import { useRouter } from "expo-router";
import { CaretRight, Wallet } from "phosphor-react-native";
import { useEffect, useState } from "react";
import { ScrollView, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DEFAULT_API_URL, getApiUrl, setApiUrlOverride } from "@/api/client";
import { Card } from "@/components/Card";
import { ScreenHeader } from "@/components/ScreenHeader";
import { PressableScale } from "@/theme/motion";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useSettings } from "@/theme/SettingsProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { type ThemeMode } from "@/theme/ThemeProvider";
const MODE_OPTIONS: ThemeMode[] = ["light", "dark"];

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { themeConfig, setThemeConfig, userName, setUserName } = useSettings();
  const [nameDraft, setNameDraft] = useState(userName);

  // Lets one installed build point at the deployed backend or your laptop,
  // switchable without a rebuild — see api/client.ts's getApiUrl/
  // setApiUrlOverride. Falls back to the build-time EXPO_PUBLIC_API_URL
  // until the stored override (if any) finishes loading.
  const [apiUrlDraft, setApiUrlDraft] = useState(DEFAULT_API_URL);
  useEffect(() => {
    getApiUrl().then(setApiUrlDraft);
  }, []);

  const applyApiUrl = () => {
    const trimmed = apiUrlDraft.trim();
    setApiUrlOverride(trimmed === DEFAULT_API_URL ? null : trimmed);
  };

  const resetApiUrl = () => {
    setApiUrlOverride(null);
    setApiUrlDraft(DEFAULT_API_URL);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScreenHeader title="Settings" />
      <ScrollView contentContainerStyle={{ padding: theme.spacing[5], paddingTop: theme.spacing[3], gap: theme.spacing[3] }}>
        <Card variant="muted">
          <Stack gap={3}>
            <Text variant="label" tone="secondary">
              Theme
            </Text>
            <HStack bg={theme.colors.bg} radius="pill" p={1}>
              {MODE_OPTIONS.map((m) => {
                const selected = themeConfig.mode === m;
                return (
                  <PressableScale
                    key={m}
                    onPress={() => setThemeConfig({ mode: m })}
                    accessibilityRole="button"
                    accessibilityLabel={`${m === "light" ? "Light" : "Dark"} theme`}
                    style={{ flex: 1 }}
                  >
                    <Stack
                      py={2}
                      radius="pill"
                      align="center"
                      bg={selected ? theme.colors.ink : "transparent"}
                    >
                      <Text variant="label" style={{ color: selected ? theme.colors.onInk : theme.colors.neutral[500], fontFamily: theme.fontFamily.medium }}>
                        {m === "light" ? "Light" : "Dark"}
                      </Text>
                    </Stack>
                  </PressableScale>
                );
              })}
            </HStack>
          </Stack>
        </Card>

        <Card variant="muted">
          <Stack gap={2}>
            <Text variant="label" tone="secondary">
              Your name
            </Text>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              onBlur={() => setUserName(nameDraft)}
              onSubmitEditing={() => setUserName(nameDraft)}
              placeholder="Devan"
              placeholderTextColor={theme.colors.neutral[500]}
              style={{ ...theme.type.body, color: theme.colors.text }}
              returnKeyType="done"
            />
          </Stack>
        </Card>

        <Card variant="muted">
          <Stack gap={2}>
            <Text variant="label" tone="secondary">
              API Server
            </Text>
            <TextInput
              value={apiUrlDraft}
              onChangeText={setApiUrlDraft}
              onBlur={applyApiUrl}
              onSubmitEditing={applyApiUrl}
              placeholder={DEFAULT_API_URL || "http://192.168.1.23:5000"}
              placeholderTextColor={theme.colors.neutral[500]}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={{ ...theme.type.body, color: theme.colors.text }}
              returnKeyType="done"
            />
            <PressableScale onPress={resetApiUrl} accessibilityRole="button" accessibilityLabel="Reset API server to default">
              <Text variant="caption" tone="accent">
                Reset to bundled default
              </Text>
            </PressableScale>
          </Stack>
        </Card>

        <PressableScale onPress={() => router.push("/budget")} accessibilityRole="button" accessibilityLabel="Budget">
          <Card variant="muted">
            <HStack align="center" gap={3}>
              <Wallet size={18} color={theme.colors.accent} />
              <Text variant="body" style={{ flex: 1 }}>
                Budget
              </Text>
              <CaretRight size={16} color={theme.colors.neutral[500]} />
            </HStack>
          </Card>
        </PressableScale>
      </ScrollView>
    </SafeAreaView>
  );
}
