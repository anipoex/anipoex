import { describe, expect, test } from "bun:test";
import { finalValue, typedValue } from "./utils";

describe("typedValue", () => {
  test("holds back a number still being typed below the range", () => {
    expect(["2", "20", "201"].map((t) => typedValue(t, 1940, 2027))).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(typedValue("2015", 1940, 2027)).toBe(2015);
  });

  test("holds back an empty field", () => {
    expect(typedValue("", 0, 500)).toBeUndefined();
    expect(typedValue("0", 0, 500)).toBe(0);
  });

  test("sends the maximum for a number past it", () => {
    expect(typedValue("1000", 0, 95)).toBe(95);
    expect(typedValue("2020", 1940, 2015)).toBe(2015);
  });
});

describe("finalValue", () => {
  test("clamps what was typed into the range", () => {
    expect(finalValue("2", 1990, 1940, 2027)).toBe(1940);
    expect(finalValue("9999", 1990, 1940, 2027)).toBe(2027);
    expect(finalValue("2015", 1990, 1940, 2027)).toBe(2015);
  });

  test("keeps the value when the field was left empty", () => {
    expect(finalValue("", 1990, 1940, 2027)).toBe(1990);
  });
});
