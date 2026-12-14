import { describe, expect, it } from "bun:test";
import { ServerError } from "@apollo/client/errors";
import { isGone } from "./gone";

const serverError = (status: number) =>
  new ServerError("Not found", {
    response: new Response(null, { status }),
    bodyText: "",
  });

describe("isGone", () => {
  it("reads a 404 as a removed thread", () => {
    expect(isGone(serverError(404))).toBe(true);
  });

  it("leaves other failures alone", () => {
    expect(isGone(serverError(500))).toBe(false);
    expect(isGone(serverError(429))).toBe(false);
    expect(isGone(new TypeError("Network request failed"))).toBe(false);
    expect(isGone(undefined)).toBe(false);
  });
});
