import { useState } from "react";
import { View } from "react-native";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { authErrorMessage } from "@/lib/auth/messages";
import { logOut } from "@/lib/auth/session";

/** Ends this phone's session; the root layout then shows the sign-in screen. */
export function LogoutButton() {
  const [leaving, setLeaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function leave() {
    setLeaving(true);
    setFailure(null);
    try {
      await logOut();
    } catch (error) {
      setFailure(authErrorMessage(error));
      setLeaving(false);
    }
  }

  return (
    <View className="gap-2">
      <Button variant="danger" icon="logout" loading={leaving} onPress={leave}>
        Log out
      </Button>
      <FormError>{failure}</FormError>
    </View>
  );
}
