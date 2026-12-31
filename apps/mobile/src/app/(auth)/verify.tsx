import { OTP_LENGTH, OTP_RESEND_SECONDS, parseEmail } from "@equeue/domain";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { OtpInput } from "@/components/otp-input";
import { AuthScreen } from "@/features/auth/auth-screen";
import { authErrorMessage } from "@/lib/auth/messages";
import { api, session } from "@/lib/auth/session";
import { formatSeconds } from "@/lib/time/countdown";
import { useCountdown } from "@/lib/time/use-countdown";

export default function VerifyScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const email = parseEmail(typeof params.email === "string" ? params.email : "");
  // Opened by a link without an address: there is nothing to check a code against.
  if (!email) return <Redirect href="/login" />;
  return <CodeForm email={email} />;
}

function CodeForm({ email }: { email: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { seconds, restart } = useCountdown(OTP_RESEND_SECONDS);
  const complete = code.length === OTP_LENGTH;
  const changeEmail = () => router.dismissTo("/login");

  async function submit() {
    setVerifying(true);
    setFailure(null);
    try {
      // Signed in: the root layout swaps these screens for the name screen or the tabs.
      await session.signIn(await api.verifyOtp(email, code));
    } catch (error) {
      setFailure(authErrorMessage(error));
      setCode("");
      setVerifying(false);
    }
  }

  async function resend() {
    setResending(true);
    setFailure(null);
    setCode("");
    try {
      await api.sendOtp(email);
      restart();
    } catch (error) {
      setFailure(authErrorMessage(error));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthScreen title="Enter the code" onBack={changeEmail}>
      <Text className="mt-1 font-body text-base text-muted">
        We sent a 6-digit code to <Text className="font-code text-text">{email}</Text>
      </Text>
      <Text className="mt-1 font-body text-sm text-muted">Check your inbox. It can take a minute; look in spam too.</Text>
      <View className="mt-6 gap-5">
        <OtpInput
          label="6-digit code"
          value={code}
          onChange={(value) => {
            setCode(value);
            setFailure(null);
          }}
          invalid={failure !== null}
          editable={!verifying}
        />
        <FormError>{failure}</FormError>
        <View className="flex-row flex-wrap items-center gap-x-2">
          {seconds > 0 ? (
            <Text className="font-body text-sm text-muted">
              Resend in <Text className="font-code text-text">{formatSeconds(seconds)}</Text>
            </Text>
          ) : (
            <Pressable role="button" onPress={resend} disabled={resending} className="min-h-11 justify-center active:opacity-70">
              <Text className="font-body-semibold text-sm text-lime">{resending ? "Sending…" : "Resend code"}</Text>
            </Pressable>
          )}
          <Text aria-hidden className="font-body text-sm text-muted">
            ·
          </Text>
          <Pressable role="button" onPress={changeEmail} className="min-h-11 justify-center active:opacity-70">
            <Text className="font-body text-sm text-muted">Change email</Text>
          </Pressable>
        </View>
        <Button onPress={submit} loading={verifying} disabled={!complete}>
          Verify and continue
        </Button>
      </View>
    </AuthScreen>
  );
}
