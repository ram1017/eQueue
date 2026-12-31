import { useRouter } from "expo-router";
import { useSyncExternalStore } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FadeUp } from "@/components/fade-up";
import { useLoader } from "@/lib/data/use-loader";
import type { NearState } from "./discover";
import { useHome } from "./home-context";
import { type DiscoverCard, discoverToCard } from "./view-models";

/** The page's side margin (px-4) and the space between cards (gap-3). */
const MARGIN = 16;
const GAP = 12;

const NEAR_MESSAGE: Partial<Record<NearState, string>> = {
  denied: "Location is off for eQueue. Allow it in your phone's settings to see events near you.",
  failed: "Could not load events near you. Try again.",
};

/** "A queue you don't want to miss": trending and opening-soon events; nearby ones after a tap. Shows once loaded. */
export function DiscoverList() {
  const { width } = useWindowDimensions();
  const { discover } = useHome();
  const { data, loadedAt } = useLoader(discover.list);
  const near = useSyncExternalStore(discover.subscribe, discover.getNear, discover.getNear);
  if (!data) return null;
  const cardWidth = (width - MARGIN * 2) * 0.78;

  return (
    <View>
      <View className="flex-row flex-wrap items-end justify-between gap-3">
        <View>
          <Text role="heading" className="font-display text-xl tracking-tight text-text">
            A queue you don&apos;t want to miss
          </Text>
          <Text className="mt-1 font-body text-sm text-muted">
            {near === "on" ? "Near you, trending and opening soon." : "Trending and opening soon."}
          </Text>
        </View>
        {near !== "on" && (
          <Button variant="ghost" onPress={() => void discover.showNear()} loading={near === "locating"}>
            Show events near me
          </Button>
        )}
      </View>
      {NEAR_MESSAGE[near] && (
        <Text role="status" className="mt-3 font-body text-sm text-alert">
          {NEAR_MESSAGE[near]}
        </Text>
      )}
      {data.length === 0 ? (
        <View className="mt-4 rounded-2xl border border-line bg-white/[0.03] p-4">
          <Text className="font-body text-sm text-muted">
            {near === "on" ? "Nothing near you or trending right now." : "Nothing trending right now. Check back soon."}
          </Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + GAP}
          decelerationRate="fast"
          keyboardShouldPersistTaps="handled"
          style={{ marginHorizontal: -MARGIN, marginTop: 16 }}
          contentContainerStyle={{ gap: GAP, paddingHorizontal: MARGIN, paddingBottom: 4 }}
        >
          {data.map((event, index) => (
            <FadeUp key={event.id} index={index} style={{ width: cardWidth }}>
              <DiscoverCardLink card={discoverToCard(event, loadedAt)} />
            </FadeUp>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function DiscoverCardLink({ card }: { card: DiscoverCard }) {
  const router = useRouter();
  return (
    <Pressable
      role="link"
      onPress={() => router.push({ pathname: "/e/[code]", params: { code: card.code } })}
      className="min-h-36 grow justify-between gap-4 rounded-2xl border border-line bg-white/[0.03] p-4 active:opacity-80"
    >
      <View>
        <Chip tone={card.badge.tone} pulse={card.badge.pulse}>
          {card.badge.label}
        </Chip>
        <Text numberOfLines={2} className="mt-3 font-body-bold text-base text-text">
          {card.title}
        </Text>
        <Text numberOfLines={1} className="mt-0.5 font-body text-xs text-muted">
          {card.subtitle}
        </Text>
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="shrink font-body text-sm text-text/80">{card.detail}</Text>
        <Text aria-hidden className="font-body text-sm text-muted">
          ›
        </Text>
      </View>
    </Pressable>
  );
}
