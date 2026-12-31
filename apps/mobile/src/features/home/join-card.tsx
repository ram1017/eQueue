import { EVENT_CODE_LENGTH, isEventCode, normalizeEventCode } from "@equeue/domain";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button } from "@/components/button";

/** "Join a queue": type the host's code, or (soon) scan the QR. */
export function JoinCard() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const complete = isEventCode(code);
  const hint = code.length > 0 && !complete ? `${EVENT_CODE_LENGTH - code.length} more to go` : "";

  function join() {
    if (complete) router.push({ pathname: "/e/[code]", params: { code } });
  }

  return (
    <View className="gap-5 rounded-3xl border border-line bg-white/[0.03] p-5 shadow-xl shadow-black/30">
      <View>
        <Text role="heading" className="font-display text-2xl tracking-tight text-text">
          Join a queue
        </Text>
        <Text className="mt-1 font-body text-sm text-muted">Enter the event code or scan the QR.</Text>
      </View>
      <View className="gap-3">
        <View>
          {/* The ring only changes colour: see text-field.tsx. */}
          <View className={`rounded-2xl border bg-black/40 shadow-[0_0_0_4px] ${focused ? "border-lime shadow-lime/15" : "border-line shadow-transparent"}`}>
            <TextInput
              aria-label="Event code"
              value={code}
              onChangeText={(text) => setCode(normalizeEventCode(text))}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={join}
              placeholder="XD3T2J"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="go"
              className="h-[3.375rem] py-0 pr-0 pl-[0.3em] text-center font-code text-2xl tracking-[0.3em] text-text placeholder:text-muted/40"
            />
          </View>
          <Text aria-live="polite" className="mt-1.5 min-h-4 text-center font-body text-xs text-muted">
            {hint}
          </Text>
        </View>
        <View className="flex-row gap-2">
          <Button onPress={join} disabled={!complete} className="flex-1">
            Join
          </Button>
          {/* QR scanning arrives with the Scan tab. */}
          <Button variant="ghost" icon="scan" disabled onPress={() => undefined}>
            Scan QR
          </Button>
        </View>
      </View>
    </View>
  );
}
