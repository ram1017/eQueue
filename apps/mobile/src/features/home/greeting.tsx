import { Text } from "react-native";
import { FadeUp } from "@/components/fade-up";
import { useSession } from "@/lib/auth/session";
import { getGreeting } from "@/lib/format/greeting";
import { displayName, firstName } from "@/lib/format/person";

/** "Good evening / Hi, Asha", by the phone's own clock. */
export function Greeting() {
  const current = useSession();
  const name = displayName(current.status === "signed-in" ? current.me.name : null);
  return (
    <FadeUp>
      <Text className="font-body-medium text-sm text-muted">{getGreeting(new Date().getHours())}</Text>
      <Text role="heading" className="mt-0.5 font-display text-3xl tracking-tight text-text">
        Hi, <Text className="text-lime">{firstName(name)}</Text>
      </Text>
    </FadeUp>
  );
}
