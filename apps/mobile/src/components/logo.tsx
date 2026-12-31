import { Text, View } from "react-native";

const BOX = { sm: "size-9 rounded-xl", md: "size-11 rounded-2xl" } as const;
const LETTER = { sm: "text-lg", md: "text-xl" } as const;

/** The Q mark with the eQueue wordmark. */
export function Logo({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <View accessible accessibilityLabel="eQueue" className="flex-row items-center gap-3">
      <View className={`items-center justify-center bg-lime shadow-[0_0_30px] shadow-lime/40 ${BOX[size]}`}>
        <Text className={`font-display-bold text-ink ${LETTER[size]}`}>Q</Text>
      </View>
      <Text className="font-display text-lg tracking-tight text-text">eQueue</Text>
    </View>
  );
}
