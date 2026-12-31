import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { FadeUp } from "@/components/fade-up";
import { Icon, type IconName } from "@/components/icon";

type EmptyStateProps = { icon: IconName; title: string; description: string; /** A Button. */ action?: ReactNode };

/** For empty lists and for errors: same shape, different icon and action. */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <FadeUp>
      <View className="items-center rounded-3xl border border-dashed border-line bg-white/[0.02] px-6 py-12">
        <View className="size-14 items-center justify-center rounded-2xl bg-lime/10 shadow-[0_0_40px_-8px] shadow-lime/40">
          <Icon name={icon} className="text-lime" />
        </View>
        <Text role="heading" className="mt-4 text-center font-display text-xl tracking-tight text-text">
          {title}
        </Text>
        <Text className="mt-1 max-w-xs text-center font-body text-sm text-muted">{description}</Text>
        {action && <View className="mt-5">{action}</View>}
      </View>
    </FadeUp>
  );
}
