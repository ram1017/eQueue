import type { EventPage } from "@equeue/contracts";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/skeleton";
import { RiseIn, SheetIn } from "./entrance";
import { JoinForm } from "./join-form";
import { NotifyButton } from "./notify-button";
import { eventPageView } from "./view-model";

type EventDetailsProps = {
  event: EventPage;
  nowMs: number;
  clock: SharedValue<number>;
  onJoined: (bookingId: string) => void;
  onNotify: (on: boolean) => void;
};

/**
 * An event, as a visitor finds it by code, link or search. What they can do follows the host's stage:
 * saved -> Notify me; queue open, live or paused -> Join; already in -> Open my place; finished -> nothing.
 */
export function EventDetails({ event, nowMs, clock, onJoined, onNotify }: EventDetailsProps) {
  const router = useRouter();
  const { badge, status, stats, details, cta } = eventPageView(event, nowMs);

  return (
    <>
      <View className="flex-row items-start gap-3">
        <Pressable
          role="link"
          aria-label="Back to home"
          onPress={() => router.navigate("/")}
          className="size-11 items-center justify-center rounded-full border border-line active:border-lime/40"
        >
          <Icon name="chevron-left" size={20} />
        </Pressable>
        <View className="flex-1">
          {/* The web's chip sits 2px lower when it has the dot. */}
          <View className={badge.pulse ? "top-0.5" : "top-0"}>
            <Chip tone={badge.tone} pulse={badge.pulse}>
              {badge.label}
            </Chip>
          </View>
          <Text role="heading" className="mt-2 font-display text-3xl tracking-tight text-text">
            {event.name}
          </Text>
          <Text className="mt-0.5 font-body text-sm text-muted">
            {event.venue} · Code <Text className="font-code text-text">{event.code}</Text>
          </Text>
        </View>
      </View>

      <View className="rounded-2xl border border-line bg-white/[0.03] px-4 py-3">
        <Text className="font-body text-sm text-text">{status}</Text>
      </View>

      {stats.length > 0 && (
        <View className="flex-row gap-3">
          {stats.map((stat, index) => (
            <RiseIn key={stat.label} clock={clock} index={index}>
              <View className="rounded-2xl border border-line bg-white/[0.03] p-4">
                <Text className="font-code text-[0.7rem] leading-normal tracking-[0.17em] text-muted uppercase">{stat.label}</Text>
                <Text className="mt-1 font-display text-3xl tracking-tight text-text">{stat.value}</Text>
              </View>
            </RiseIn>
          ))}
        </View>
      )}

      <View className="rounded-2xl border border-line">
        {details.map((row, index) => (
          <View key={row.label} className={`gap-0.5 px-4 py-3 ${index > 0 ? "border-t border-line" : ""}`}>
            <Text className="font-body text-sm text-muted">{row.label}</Text>
            <Text className="font-body text-sm text-text">{row.value}</Text>
          </View>
        ))}
      </View>

      <SheetIn clock={clock}>
        <View className="rounded-3xl border border-line bg-white/[0.04] p-5">
          {cta.kind === "join" && <JoinForm code={event.code} maxGroupSize={cta.maxGroupSize} onJoined={onJoined} />}
          {cta.kind === "notify" && <NotifyButton eventId={event.id} on={cta.on} onChange={onNotify} />}
          {cta.kind === "joined" && (
            <View className="gap-3">
              <Text className="text-center font-body text-sm text-muted">You are in this queue.</Text>
              <Button onPress={() => router.push({ pathname: "/queue/[id]", params: { id: cta.bookingId } })}>Open my place</Button>
            </View>
          )}
          {cta.kind === "closed" && <Text className="text-center font-body text-sm text-muted">This queue is closed.</Text>}
        </View>
      </SheetIn>
    </>
  );
}

export function EventSkeleton() {
  return (
    <View aria-hidden className="gap-6">
      <View className="flex-row items-center gap-3">
        <Skeleton className="size-11 rounded-full" />
        <Skeleton className="h-10 w-72 shrink" />
      </View>
      <Skeleton className="h-72 rounded-3xl" />
      <Skeleton className="h-56 rounded-3xl" />
    </View>
  );
}
