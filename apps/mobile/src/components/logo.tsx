import { Text, View } from "react-native";

/** The Q mark with the eQueue wordmark. */
export function Logo() {
  return (
    <View accessible accessibilityLabel="eQueue" className="flex-row items-center gap-3">
      <View className="size-11 items-center justify-center rounded-2xl bg-lime shadow-[0_0_30px] shadow-lime/40">
        <Text className="font-display-bold text-xl text-ink">Q</Text>
      </View>
      <Text className="font-display text-lg tracking-tight text-text">eQueue</Text>
    </View>
  );
}
