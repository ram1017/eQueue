export type ActivityView = "joined" | "hosted";

/** `?view=hosted` opens Hosted; anything else falls back to Joined. */
export function parseActivityView(value: string | string[] | undefined): ActivityView {
  return value === "hosted" ? "hosted" : "joined";
}

export type JoinedSection<T> = { key: "coming" | "history"; label: string; items: T[] };

/** Activity › Joined: queues still to come first, then finished ones. Empty sections are dropped. */
export function joinedSections<T>(upcoming: readonly T[], past: readonly T[]): JoinedSection<T>[] {
  const sections: JoinedSection<T>[] = [
    { key: "coming", label: "Coming up", items: [...upcoming] },
    { key: "history", label: "Served & past", items: [...past] },
  ];
  return sections.filter((section) => section.items.length > 0);
}
