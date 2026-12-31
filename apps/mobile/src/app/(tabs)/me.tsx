import { View } from "react-native";
import { PlaceholderScreen } from "@/components/placeholder-screen";
import { LogoutButton } from "@/features/auth/logout-button";
import { useSession } from "@/lib/auth/session";

export default function MeScreen() {
  const current = useSession();
  const name = current.status === "signed-in" ? current.me.name : null;
  return (
    <PlaceholderScreen title="Me" note={name ? `Signed in as ${name}.` : "Your profile."}>
      <View className="mt-6">
        <LogoutButton />
      </View>
    </PlaceholderScreen>
  );
}
