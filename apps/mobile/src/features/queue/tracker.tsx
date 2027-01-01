import type { BookingSummary } from "@equeue/contracts";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chip } from "@/components/chip";
import { FadeUp } from "@/components/fade-up";
import { Icon } from "@/components/icon";
import { useLiveBooking } from "@/lib/live/use-live-booking";
import { BookingDetails } from "./booking-details";
import { Lane } from "./lane";
import { LeaveQueue } from "./leave-queue";
import { LimeStage } from "./lime-stage";
import { Pass, PASS_HEIGHT } from "./pass";
import { limeLevel } from "./stage";
import { CalledWords, useRoll, WaitingWords } from "./stage-words";
import { bookingToTracker, canLeaveQueue, stageWords, trackerBadge, type TrackerState } from "./view-model";

/** How much of the panel shows before scrolling: the lane, "Leave queue", and the top of the details. */
const PEEK = 236;

const NOTES: Partial<Record<TrackerState["phase"], string>> = {
  queued: "The event has not started yet. Your place is kept; the countdown begins when the host starts.",
  paused: "The host paused for a moment. Your place is kept; the wait comes back when they resume.",
};

/**
 * Your place, live: lime rises up the screen as the line moves, and floods it on your turn. The panel under it holds the
 * line in front of you, Leave, and the booking's details, and scrolls up over the stage.
 */
export function Tracker({ initial, nowMs, onHome }: { initial: BookingSummary; nowMs: number; onHome: () => void }) {
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  // Measured, because Android counts the system bars differently from phone to phone.
  const [{ width, height }, setSize] = useState({ width: screen.width, height: screen.height });
  const { booking, connected } = useLiveBooking(initial);
  // The event's name and venue, which the lime stays under until it is your turn. A long name takes two lines.
  const [nameHeight, setNameHeight] = useState(48);
  const state = bookingToTracker(booking, nowMs);
  const { event } = booking;

  const stage = height - PEEK - insets.bottom;
  const top = insets.top + 74;
  const level = limeLevel(state, { stage, top: top + nameHeight + 8, screen: height });
  const passBottom = Math.max(32, insets.bottom + 16);
  const waiting = "progress" in state;
  const rolled = useRoll(waiting ? stageWords(state).numeral : state.phase);

  return (
    <View className="flex-1 bg-bg" onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}>
      {/* Dark clock and battery once the lime is behind them. */}
      <StatusBar style={level < insets.top / 2 ? "dark" : "light"} />
      <LimeStage width={width} height={height} level={level} flood={state.phase === "called"}>
        {(onLime) =>
          waiting ? (
            <WaitingWords event={event} state={state} stage={stage} rolled={rolled} top={top} width={width} onLime={onLime} onNameHeight={setNameHeight} />
          ) : (
            state.phase === "called" && <CalledWords event={event} top={top} width={width} bottom={height - passBottom - PASS_HEIGHT} onLime={onLime} />
          )
        }
      </LimeStage>

      {state.phase === "finished" ? (
        <ScrollView contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 24 }}>
          <FadeUp>
            <View className="rounded-3xl border border-lime/25 bg-linear-to-br from-surface to-panel p-6">
              <Chip tone={state.tone}>{state.label}</Chip>
              <Text role="heading" className="mt-3 font-display text-xl tracking-tight text-text">
                {event.name} <Text className="text-muted">· {event.venue}</Text>
              </Text>
              <Text className="mt-6 font-body text-base text-muted">This queue is finished. Your booking is kept in Past.</Text>
            </View>
          </FadeUp>
          <FadeUp index={1}>
            <View className="rounded-3xl border border-line bg-panel p-6 pb-3">
              <BookingDetails booking={booking} nowMs={nowMs} />
            </View>
          </FadeUp>
        </ScrollView>
      ) : (
        <Panel away={!waiting} stage={stage} height={height}>
          <View className="flex-row items-baseline justify-between">
            <Text role="heading" className="font-body-extrabold text-base text-text">
              {state.phase === "live" ? "In front of you" : "Your place is kept"}
            </Text>
            {event.maxGroupSize > 1 && <Text className="font-body text-sm text-muted">Your group: {booking.partySize}</Text>}
          </View>
          {state.phase === "live" && <Lane ahead={state.ahead} screenWidth={width} />}
          {NOTES[state.phase] && (
            <View className="flex-row gap-2">
              <Icon name="clock" size={16} className="mt-0.5 text-lime" />
              <Text className="flex-1 font-body text-sm text-muted">{NOTES[state.phase]}</Text>
            </View>
          )}
          {canLeaveQueue(state) && <LeaveQueue bookingId={booking.id} state={state} onLeft={onHome} />}
          <View className="mt-2">
            <BookingDetails booking={booking} nowMs={nowMs} />
          </View>
        </Panel>
      )}
      {state.phase === "called" && <Pass booking={booking} bottom={passBottom} />}

      <View pointerEvents="box-none" className="absolute inset-x-4 flex-row items-center justify-between" style={{ top: insets.top + 10 }}>
        <Pressable role="link" aria-label="Back to home" onPress={onHome} className="size-11 items-center justify-center rounded-full border border-line bg-panel active:bg-surface">
          <Icon name="chevron-left" size={20} />
        </Pressable>
        {state.phase !== "finished" && <Status state={state} connected={connected} />}
      </View>
    </View>
  );
}

/** What is going on, on its own dark pill so it reads on the lime too. */
function Status({ state, connected }: { state: TrackerState; connected: boolean }) {
  const { label, pulse } = trackerBadge(state);
  return (
    <View role="status" aria-live="polite" className="flex-row items-center gap-2 rounded-full border border-line bg-panel px-4 py-2.5">
      {connected && pulse && <View className="size-1.5 rounded-full bg-lime" />}
      <Text className={`font-body-extrabold text-sm ${connected ? "text-text" : "text-muted"}`}>{connected ? label : "Reconnecting… your place is safe."}</Text>
    </View>
  );
}

/** Scrolls up over the stage. On your turn it drops out of the way. */
function Panel({ away, stage, height, children }: { away: boolean; stage: number; height: number; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const gone = useSharedValue(away ? 1 : 0);
  useEffect(() => {
    gone.set(withTiming(away ? 1 : 0, { duration: 550, easing: Easing.bezier(0.2, 0.85, 0.25, 1) }));
  }, [away, gone]);
  const drop = useAnimatedStyle(() => ({ transform: [{ translateY: gone.get() * height }] }));

  return (
    <Animated.View pointerEvents={away ? "none" : "auto"} aria-hidden={away} style={[{ flex: 1 }, drop]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: stage }}>
        <View className="gap-4 rounded-t-[2rem] border-t border-line bg-panel px-6 pt-6" style={{ paddingBottom: insets.bottom + 24, minHeight: height - stage }}>
          {children}
        </View>
      </ScrollView>
    </Animated.View>
  );
}
