import { expect, test } from "bun:test";
import { crc32, inflateSync } from "node:zlib";
import { encodePng } from "./png.js";

test("pixelsSurviveAsAValidPng", () => {
  const data = Uint8Array.from({ length: 3 * 2 * 4 }, (_, i) => i * 9);
  const png = encodePng({ data, width: 3, height: 2 });

  const chunks = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const typed = png.subarray(at + 4, at + 8 + length);
    expect(png.readUInt32BE(at + 8 + length)).toBe(crc32(typed));
    chunks.push([typed.toString("latin1", 0, 4), typed.subarray(4)]);
    at += length + 12;
  }
  expect(chunks.map(([type]) => type)).toEqual(["IHDR", "IDAT", "IEND"]);
  expect([...chunks[0][1]]).toEqual([0, 0, 0, 3, 0, 0, 0, 2, 8, 6, 0, 0, 0]);
  const rows = inflateSync(chunks[1][1]);
  expect([...rows]).toEqual([
    0,
    ...data.subarray(0, 12),
    0,
    ...data.subarray(12),
  ]);
});
