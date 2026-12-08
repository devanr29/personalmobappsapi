import type { ReactNode } from "react";
import { ScrollView } from "react-native";

import { HStack } from "@/theme/primitives";

// v4: budget pickers use the shared lime-pill Chip.
export { Chip } from "@/components/Chip";

/** Horizontal scroller for a row of Chips. Used anywhere a picker needs to
 * fit an unbounded list of options (wallets, categories) in one row. */
export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <HStack gap={2}>{children}</HStack>
    </ScrollView>
  );
}
