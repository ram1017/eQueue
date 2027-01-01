import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { Chip } from "@/components/chip";
import type { TicketData } from "./view-models";

type TicketProps = { ticket: TicketData; onPress: () => void };

/** Ticket-style card: details and a badge on the left, one big figure on the right behind a perforated edge. */
export function Ticket({ ticket, onPress }: TicketProps) {
  const { title, subtitle, figure, figureCaption, badge, highlighted } = ticket;
  return (
    <Pressable
      role="link"
      onPress={onPress}
      aria-label={`${title}. ${subtitle}. ${badge.label}. ${figure} ${figureCaption}`}
      className={`rounded-2xl shadow-lg active:opacity-80 ${highlighted ? "shadow-black/20" : "shadow-black/10"}`}
    >
      <View
        className={`min-h-24 flex-row items-stretch justify-between gap-4 overflow-hidden rounded-2xl border p-4 ${
          highlighted ? "border-lime/35 bg-white/[0.04]" : "border-line bg-linear-to-br from-white/[0.055] to-white/[0.015]"
        }`}
      >
        <View className="flex-1">
          <Text numberOfLines={2} className="font-body-bold text-base text-text">
            {title}
          </Text>
          <Text className="mt-0.5 font-body text-xs text-muted">{subtitle}</Text>
          <View className="mt-2.5">
            <Chip tone={badge.tone} pulse={badge.pulse}>
              {badge.label}
            </Chip>
          </View>
        </View>
        <View className="-my-4 min-w-24 items-end justify-center py-4 pl-[1.0625rem]">
          <Perforation />
          <Text className="font-display-medium text-3xl leading-none tracking-tight text-lime-soft">{figure}</Text>
          <Text className="mt-1.5 text-right font-body text-xs text-muted">{figureCaption}</Text>
        </View>
      </View>
    </Pressable>
  );
}

/** A dashed line with a notch cut into the card at both ends. Android cannot dash one side of a box, so it is drawn. */
function Perforation() {
  const [height, setHeight] = useState(0);
  return (
    <View pointerEvents="none" className="absolute inset-y-0 left-0 w-px" onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <Svg width={1} height={height} className="text-line">
        <Line x1={0.5} y1={0} x2={0.5} y2={height} stroke="currentColor" strokeWidth={1} strokeDasharray="3 2.4" />
      </Svg>
      <View className="absolute -top-2 -left-[0.4375rem] size-4 rounded-full border border-line bg-bg" />
      <View className="absolute -bottom-2 -left-[0.4375rem] size-4 rounded-full border border-line bg-bg" />
    </View>
  );
}
