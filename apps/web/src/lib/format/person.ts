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
