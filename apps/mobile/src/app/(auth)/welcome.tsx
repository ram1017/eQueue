import { USER_NAME_MAX } from "@equeue/contracts";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { AuthScreen } from "@/features/auth/auth-screen";
import { authErrorMessage } from "@/lib/auth/messages";
import { api, session, useSession } from "@/lib/auth/session";

/** First sign-in only: the account exists but has no name yet (Me.name is null). */
export default function WelcomeScreen() {
  const current = useSession();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const valid = name.trim().length > 0;

  async function submit() {
    if (!valid || saving || current.status !== "signed-in") return;
    setSaving(true);
    setFailure(null);
    try {
      // With a name, the root layout swaps this screen for the tabs.
      await session.updateMe(current.token, await api.updateMyName(name.trim()));
    } catch (error) {
      setFailure(authErrorMessage(error));
      setSaving(false);
    }
  }

  return (
    <AuthScreen title="What should we call you?">
      <Text className="mt-1 font-body text-base text-muted">Hosts see this name when you are in their queue.</Text>
      <View className="mt-6 gap-4">
        <View className="gap-2">
          <Text aria-hidden className="font-body-medium text-sm text-muted">
            Your name
          </Text>
          <TextField
            label="Your name"
            placeholder="Asha"
            autoComplete="given-name"
            autoFocus
            inviting
            maxLength={USER_NAME_MAX}
            returnKeyType="done"
            value={name}
            onChangeText={(text) => {
              setName(text);
              setFailure(null);
            }}
            onSubmitEditing={submit}
            invalid={failure !== null}
          />
          <FormError>{failure}</FormError>
        </View>
        <Button onPress={submit} loading={saving} disabled={!valid}>
          Continue
        </Button>
      </View>
    </AuthScreen>
  );
}
