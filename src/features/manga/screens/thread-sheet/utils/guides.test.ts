import { describe, expect, it } from "bun:test";
import { ELBOW_Y, INDENT, lineX } from "../constants";
import { guideSegments } from "./guides";

describe("guideSegments", () => {
  it("draws nothing for a lone top-level comment", () => {
    expect(guideSegments(0, "", false)).toEqual([]);
  });

  it("starts the replies' line under a comment that opens", () => {
    const [line] = guideSegments(0, "", true);
    expect(line.x).toBe(lineX(0) - 1);
    expect(line.height).toBe("fill");
  });

  it("ends the elbow at the avatar for the last reply", () => {
    const [down, across] = guideSegments(1, "0", false);
    expect(down.height).toBe(ELBOW_Y + 1);
    expect(across.width).toBe(INDENT - down.x);
  });

  it("runs on the lines of levels with more below", () => {
    const segments = guideSegments(2, "10", false);
    expect(segments[0]).toMatchObject({ x: lineX(0) - 1, height: "fill" });
    expect(segments[1].height).toBe(ELBOW_Y + 1);
  });
});
