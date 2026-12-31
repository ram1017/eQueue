import { parseEmail } from "@equeue/domain";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { AuthScreen } from "@/features/auth/auth-screen";
import { ApiRequestError } from "@/lib/api/errors";
import { authErrorMessage } from "@/lib/auth/messages";
import { api } from "@/lib/auth/session";

/** One field: the email address the code is sent to. */
export default function LoginScreen() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const email = parseEmail(input);
  const showError = touched && input.trim().length > 0 && !email;

  async function submit() {
    setTouched(true);
    if (!email || sending) return;
    setSending(true);
    setFailure(null);
    try {
      await api.sendOtp(email);
    } catch (error) {
      // A code sent less than 30 s ago is still valid: carry on to the code screen.
      if (!(error instanceof ApiRequestError && error.code === "RESEND_TOO_SOON")) {
        setFailure(authErrorMessage(error));
        return;
      }
    } finally {
      setSending(false);
    }
    router.push({ pathname: "/verify", params: { email } });
  }

  return (
    <AuthScreen title="Welcome">
      <Text className="mt-1 font-body text-base text-muted">Sign in with your email.</Text>
      <View className="mt-6 gap-4">
        <View className="gap-2">
          <TextField
            label="Email"
            inviting
            smallPlaceholder
            placeholder="you@example.com"
            keyboardType="email-address"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="send"
            value={input}
            onChangeText={(text) => {
              setInput(text);
              setFailure(null);
            }}
            onBlur={() => setTouched(true)}
            onSubmitEditing={submit}
            invalid={showError}
          />
          <FormError>{showError ? "Enter a valid email address." : failure}</FormError>
        </View>
        <Button onPress={submit} loading={sending} disabled={!email}>
          Send code
        </Button>
      </View>
      <Text className="mt-6 font-body text-xs text-muted">By continuing you accept the Terms and Privacy policy.</Text>
    </AuthScreen>
  );
}
