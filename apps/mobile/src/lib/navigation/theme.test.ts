import { describe, expect, it } from "vitest";
import { screenTheme } from "./theme";

const base = { dark: true, colors: { background: "rgb(1, 1, 1)", card: "rgb(18, 18, 18)", text: "white", border: "grey" } };

describe("screenTheme", () => {
  it("paints everything behind our screens in the app's own background, so a tab switch never flashes", () => {
    const { colors } = screenTheme(base, "#060b08", "#eaf5ed");
    expect(colors).toEqual({ background: "#060b08", card: "#060b08", text: "#eaf5ed", border: "grey" });
  });

  it("stays dark when the theme colours are not known", () => {
    expect(screenTheme(base, undefined, undefined).colors).toEqual(base.colors);
  });
});
