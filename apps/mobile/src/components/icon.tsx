import Svg, { Circle, Path } from "react-native-svg";

const PATHS = {
  home: <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  search: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Path d="m20 20-3.5-3.5" />
    </>
  ),
  scan: <Path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16" />,
  clock: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  user: (
    <>
      <Circle cx="12" cy="8" r="4" />
      <Path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </>
  ),
  check: <Path d="m5 12.5 4.5 4.5L19 7" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  "chevron-left": <Path d="m15 6-6 6 6 6" />,
  ticket: (
    <>
      <Path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
      <Path d="M14 6v2m0 3v2m0 3v2" />
    </>
  ),
  alert: <Path d="M12 3 2 20h20zM12 10v4m0 3.5v.01" />,
  "wifi-off": <Path d="M5 12.5a10 10 0 0 1 5-2.7m9 2.7a10 10 0 0 0-5.5-2.8M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />,
  logout: <Path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l4-4-4-4M14 12H4" />,
} as const;

export type IconName = keyof typeof PATHS;

/** The web's stroke icons, drawn natively. Colour comes from a text class, e.g. `text-lime`. */
export function Icon({ name, size = 24, className = "text-text" }: { name: IconName; size?: number; className?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {PATHS[name]}
    </Svg>
  );
}
