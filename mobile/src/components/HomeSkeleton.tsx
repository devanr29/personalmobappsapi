import { Skeleton } from "./Skeleton";
import { HStack, Stack } from "@/theme/primitives";
import { useTheme } from "@/theme/ThemeProvider";

/** Mirrors the v4 Home layout (greeting, ink pill, chips, hero, 2 tiles, tasks) so nothing jumps when data arrives. */
export function HomeSkeleton() {
  const theme = useTheme();
  const r = theme.radius;

  return (
    <Stack gap={5}>
      <HStack gap={3} align="flex-start">
        <Stack flex={1} gap={2}>
          <Skeleton height={34} width="70%" radius={r.sm} />
          <Skeleton height={34} width="45%" radius={r.sm} />
        </Stack>
        <Skeleton height={40} width={40} radius={r.full} />
        <Skeleton height={40} width={40} radius={r.full} />
      </HStack>
      <Skeleton height={52} radius={r.pill} />
      <HStack gap={2}>
        <Skeleton height={36} width={56} radius={r.pill} />
        <Skeleton height={36} width={72} radius={r.pill} />
        <Skeleton height={36} width={76} radius={r.pill} />
      </HStack>
      <Skeleton height={168} radius={r.lg} />
      <HStack gap={3}>
        <Skeleton height={104} radius={r.lg} style={{ flex: 1 }} />
        <Skeleton height={104} radius={r.lg} style={{ flex: 1 }} />
      </HStack>
      <Skeleton height={30} width="50%" radius={r.sm} />
      <Skeleton height={22} radius={r.sm} />
      <Skeleton height={22} radius={r.sm} />
    </Stack>
  );
}
