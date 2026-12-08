import type { TabTriggerSlotProps } from "expo-router/ui";
import type { Icon } from "phosphor-react-native";
import { Pressable, View } from "react-native";

import { fireHaptic } from "@/theme/motion";
import { Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export type TabButtonProps = TabTriggerSlotProps & {
  IconComponent: Icon;
  label: string;
};

/** One slot of the floating ink capsule. The active tab is a lime pill with its icon and label.
 *  Inactive tabs show only a dimmed icon. The switch is instant on purpose: tabs are pressed 100+
 *  times a day, so a selection haptic is the only feedback. */
export function TabButton({ IconComponent, label, isFocused, onPress, ...props }: TabButtonProps) {
  const theme = useTheme();

  return (
    <Pressable
      {...props}
      onPress={(e) => {
        if (!isFocused) fireHaptic("selection");
        onPress?.(e);
      }}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={{ flexGrow: isFocused ? 0 : 1, alignItems: "center", justifyContent: "center", minWidth: 48, minHeight: 48 }}
    >
      {isFocused ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing[1.5],
            height: 44,
            paddingHorizontal: theme.spacing[4],
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.highlight,
          }}
        >
          <IconComponent size={20} weight="fill" color={theme.colors.onHighlight} />
          <Text variant="label" style={{ color: theme.colors.onHighlight, fontFamily: theme.fontFamily.medium }}>
            {label}
          </Text>
        </View>
      ) : (
        // Dimmed onInk: about 5:1 against the capsule in both modes.
        <View style={{ opacity: 0.6 }}>
          <IconComponent size={22} color={theme.colors.onInk} />
        </View>
      )}
    </Pressable>
  );
}
