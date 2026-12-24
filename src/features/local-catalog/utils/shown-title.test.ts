import { describe, expect, it } from "bun:test";
import { UserTitleLanguage } from "@/graphql/types.generated";
import { shownTitle } from "./shown-title";

const title = {
  userPreferred: "Stored",
  english: "English",
  romaji: "Romaji",
  native: "Native",
};

describe("shownTitle", () => {
  it("follows the title language, stylised or not", () => {
    expect(shownTitle(title, UserTitleLanguage.English)).toBe("English");
    expect(shownTitle(title, UserTitleLanguage.EnglishStylised)).toBe(
      "English",
    );
    expect(shownTitle(title, UserTitleLanguage.Romaji)).toBe("Romaji");
    expect(shownTitle(title, UserTitleLanguage.RomajiStylised)).toBe("Romaji");
    expect(shownTitle(title, UserTitleLanguage.Native)).toBe("Native");
    expect(shownTitle(title, UserTitleLanguage.NativeStylised)).toBe("Native");
  });

  it("is romaji when the language isn't known", () => {
    expect(shownTitle(title)).toBe("Romaji");
  });

  it("falls back to English, romaji, then native", () => {
    const { Native, English } = UserTitleLanguage;
    expect(shownTitle({ ...title, native: "" }, Native)).toBe("English");
    expect(shownTitle({ romaji: "Romaji", native: "N" }, English)).toBe(
      "Romaji",
    );
    expect(shownTitle({ native: "Native" }, English)).toBe("Native");
  });

  it("uses the stored title only when no field has one", () => {
    expect(shownTitle({ userPreferred: "Stored", english: " " })).toBe(
      "Stored",
    );
    expect(shownTitle({})).toBeUndefined();
  });
});
