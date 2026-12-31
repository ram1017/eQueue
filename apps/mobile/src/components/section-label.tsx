import { Text } from "react-native";

/** Small mono caps label that titles a group of cards. */
export function SectionLabel({ children }: { children: string }) {
  return (
    <Text role="heading" className="font-code text-[0.7rem] leading-normal tracking-[0.17em] text-lime/70 uppercase">
      {children}
    </Text>
  );
}
