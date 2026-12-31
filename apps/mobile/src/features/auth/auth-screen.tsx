import type { ReactNode } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FadeUp } from "@/components/fade-up";
import { Logo } from "@/components/logo";
import { Glow } from "./glow";
import { GradientText } from "./gradient-text";

/** Sign in, code and name: the brand on top and the form in a card, like the web on a phone. */
export function AuthScreen({ title, onBack, children }: { title: string; onBack?: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 overflow-hidden bg-bg">
      <Glow fromClassName="text-lime" toClassName="text-mint" />
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}
        >
          {/* Two rows that share the free height, like the web's grid. With the keyboard open there is none to share. */}
          <View className="grow justify-between px-6 pt-10 pb-8">
            <Logo />
            <FadeUp style={{ marginTop: 32 }}>
              <View accessible role="heading" aria-label="Skip the line. Keep the moment.">
                <Text className="font-display text-4xl leading-[1.05] tracking-tight text-text">Skip the line.</Text>
                <GradientText fromClassName="text-lime" toClassName="text-mint">
                  Keep the moment.
                </GradientText>
              </View>
              <Text className="mt-4 max-w-sm font-body text-base text-muted">Join queues from anywhere and arrive just in time.</Text>
            </FadeUp>
          </View>
          <View className="grow justify-center px-6 pb-10">
            <FadeUp delay={120}>
              <View className="rounded-[1.75rem] border border-line bg-forest/80 p-6 shadow-2xl shadow-black/40">
                {onBack && (
                  <Pressable role="button" aria-label="Back" onPress={onBack} className="-ml-2 mb-4 min-h-11 flex-row items-center gap-1 self-start px-2 active:opacity-70">
                    <Text aria-hidden className="font-body text-sm text-muted">
                      ‹
                    </Text>
                    <Text className="font-body text-sm text-muted">Back</Text>
                  </Pressable>
                )}
                <Text role="heading" className="font-display text-3xl tracking-tight text-text">
                  {title}
                </Text>
                {children}
              </View>
            </FadeUp>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
