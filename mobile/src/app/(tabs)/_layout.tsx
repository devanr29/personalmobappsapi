import { CalendarBlank, ChatCircleDots, House, SquaresFour, Wallet } from "phosphor-react-native";
import { Tabs, TabList, TabSlot, TabTrigger } from "expo-router/ui";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TabButton } from "@/components/tabs/TabButton";
import { HStack } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export default function TabLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs>
      <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
        <TabSlot />
      </View>
      <TabList style={{ display: "none" }}>
        <TabTrigger name="index" href="/" />
        <TabTrigger name="chat" href="/chat" />
        <TabTrigger name="calendar" href="/calendar" />
        <TabTrigger name="budget" href="/budget" />
        <TabTrigger name="more" href="/more" />
      </TabList>
      {/* Floating ink capsule. It sits in its own strip below the content (not over it), so
          no screen has to pad for it. */}
      <View style={{ backgroundColor: theme.colors.bg, paddingHorizontal: theme.spacing[5], paddingTop: theme.spacing[2], paddingBottom: Math.max(insets.bottom, theme.spacing[3]) }}>
        <HStack
          align="center"
          p={1.5}
          radius="pill"
          bg={theme.colors.ink}
          style={{ ...theme.elevation.md, borderCurve: "continuous" }}
        >
          <TabTrigger name="index" asChild>
            <TabButton IconComponent={House} label="Home" />
          </TabTrigger>
          <TabTrigger name="chat" asChild>
            <TabButton IconComponent={ChatCircleDots} label="Chat" />
          </TabTrigger>
          <TabTrigger name="calendar" asChild>
            <TabButton IconComponent={CalendarBlank} label="Calendar" />
          </TabTrigger>
          <TabTrigger name="budget" asChild>
            <TabButton IconComponent={Wallet} label="Budget" />
          </TabTrigger>
          <TabTrigger name="more" asChild>
            <TabButton IconComponent={SquaresFour} label="More" />
          </TabTrigger>
        </HStack>
      </View>
    </Tabs>
  );
}
