import { type ReactNode, useEffect } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type BottomSheetProps = { open: boolean; /** Back button, or a tap beside it. */ onClose: () => void; title: string; description?: string; children: ReactNode };

/** The web's dialog on phones: a sheet that comes up from the bottom over the dimmed page. */
export function BottomSheet({ open, onClose, ...content }: BottomSheetProps) {
  return (
    <Modal visible={open} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable aria-label="Close" onPress={onClose} className="absolute inset-0 bg-black/60" />
        <Sheet {...content} />
      </View>
    </Modal>
  );
}

function Sheet({ title, description, children }: Omit<BottomSheetProps, "open" | "onClose">) {
  const insets = useSafeAreaInsets();
  const up = useSharedValue(0);
  useEffect(() => {
    up.set(withTiming(1, { duration: 350, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }));
  }, [up]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: `${(1 - up.get()) * 100}%` }] }));

  return (
    <Animated.View style={slide}>
      <View role="dialog" aria-modal aria-label={title} className="rounded-t-3xl border border-line bg-forest p-6" style={{ paddingBottom: Math.max(24, insets.bottom) }}>
        <View className="mb-5 h-1 w-10 self-center rounded-full bg-line" />
        <Text role="heading" className="font-display text-2xl tracking-tight text-text">
          {title}
        </Text>
        {description && <Text className="mt-2 font-body text-base text-muted">{description}</Text>}
        <View className="mt-6">{children}</View>
      </View>
    </Animated.View>
  );
}
