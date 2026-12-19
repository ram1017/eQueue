/** What to call someone who has not typed a name yet (Me.name is null until the welcome step). */
export const NAMELESS = "Guest";

/** The name to show: theirs, or "Guest". */
export function displayName(name: string | null): string {
  return name ?? NAMELESS;
}

/** "Alex Kumar" -> "Alex" */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

/** "Alex Kumar" -> "AK"; one word gives one letter. */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : undefined];
  return letters
    .map((word) => word?.[0] ?? "")
    .join("")
    .toUpperCase();
}
