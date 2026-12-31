import { Text } from "react-native";

/** What went wrong, in red, read out by screen readers as soon as it shows. */
export function FormError({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <Text role="alert" accessibilityLiveRegion="polite" className="font-body text-sm text-alert">
      {children}
    </Text>
  );
}
