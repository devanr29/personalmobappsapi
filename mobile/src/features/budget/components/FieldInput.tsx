import { TextInput } from "react-native";

import { Box } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

export function FieldInput(props: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  keyboardType?: "default" | "number-pad" | "numbers-and-punctuation" | "decimal-pad";
  multiline?: boolean;
  maxLength?: number;
}) {
  const theme = useTheme();
  return (
    <Box p={3} radius="md" bg={theme.colors.bg} style={{ borderWidth: 1, borderColor: theme.colors.divider }}>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={theme.colors.neutral[500]}
        keyboardType={props.keyboardType ?? "default"}
        multiline={props.multiline}
        maxLength={props.maxLength}
        style={{ ...theme.type.body, color: theme.colors.text }}
        accessibilityLabel={props.placeholder}
      />
    </Box>
  );
}
