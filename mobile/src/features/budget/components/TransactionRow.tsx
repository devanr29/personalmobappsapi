import { ArrowDownLeft, ArrowUpRight } from "phosphor-react-native";

import { IconBadge } from "@/components/IconBadge";
import type { Transaction } from "@/features/budget/types";
import { formatBudgetTime } from "@/features/budget/utils/budgetDate";
import { HStack, Stack, Text } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { formatRupiah } from "@/utils/currency";

export function TransactionRow({ txn }: { txn: Transaction }) {
  const theme = useTheme();
  const isExpense = txn.direction === "expense";
  const sign = isExpense ? "-" : txn.direction === "income" ? "+" : "";

  return (
    <HStack align="center" gap={3} py={3} px={4}>
      <IconBadge
        IconComponent={isExpense ? ArrowUpRight : ArrowDownLeft}
        tone={isExpense ? "neutral" : "positive"}
        size={32}
      />
      <Stack flex={1} gap={0.5}>
        <Text variant="body" numberOfLines={2}>
          {txn.note || txn.categoryName || "Transaction"}
        </Text>
        <Text variant="caption" tone="faint">
          {[txn.categoryName, txn.walletName, formatBudgetTime(txn.occurredAt)].filter(Boolean).join(" · ")}
        </Text>
      </Stack>
      <Text
        variant="body"
        tone={isExpense ? "primary" : "positive"}
        numeric
        style={{ color: isExpense ? theme.colors.neutral[300] : theme.status.comfortable }}
      >
        {sign}
        {formatRupiah(txn.amount)}
      </Text>
    </HStack>
  );
}
