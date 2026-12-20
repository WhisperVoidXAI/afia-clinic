import { describe, expect, it } from "vitest";
import { addDays, bpLevel, initials, isoDate, minutesOfDay, money, weekStart } from "./utils";
import { dictionaries } from "./i18n-dict";

describe("calendar helpers", () => {
  it("starts the working week on Saturday", () => {
    const wednesday = new Date(2026, 11, 16);
    expect(weekStart(wednesday).getDay()).toBe(6);
    expect(isoDate(weekStart(wednesday))).toBe("2026-12-12");
    const saturday = new Date(2026, 11, 12);
    expect(isoDate(weekStart(saturday))).toBe("2026-12-12");
  });
  it("adds days and reads minutes of day", () => {
    expect(isoDate(addDays(new Date(2026, 11, 31), 1))).toBe("2027-01-01");
    expect(minutesOfDay("2026-12-19T09:45:00")).toBe(585);
  });
});

describe("clinical helpers", () => {
  it("classifies blood pressure like the backend", () => {
    expect(bpLevel(115, 75)).toBe("normal");
    expect(bpLevel(125, 75)).toBe("elevated");
    expect(bpLevel(135, 85)).toBe("high");
    expect(bpLevel(190, 100)).toBe("crisis");
    expect(bpLevel(null, 80)).toBeNull();
  });
  it("formats money and initials", () => {
    expect(money(25, "en")).toContain("25");
    expect(initials("Dr. Rana Haddad")).toBe("RH");
  });
});

describe("i18n", () => {
  it("has the same keys in Arabic and English", () => {
    expect(Object.keys(dictionaries.ar).sort()).toEqual(Object.keys(dictionaries.en).sort());
  });
});
