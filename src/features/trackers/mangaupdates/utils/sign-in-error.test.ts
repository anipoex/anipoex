import { expect, mock, test } from "bun:test";

mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));

const { NetworkError } = await import("@/graphql/utils");
const { mangaupdates } = await import("../../definitions");
const { TrackerAuthError, TrackerBusyError } = await import(
  "../../utils/request"
);
const { signInError } = await import("./sign-in-error");

test("a failed sign-in says why, never repeating what was typed", () => {
  expect(signInError(new TrackerAuthError(mangaupdates, 401))).toBe(
    "Wrong username or password",
  );
  expect(signInError(new TrackerBusyError("busy"))).toMatch(/busy/);
  expect(signInError(new NetworkError("no"))).toMatch(/reach/);
  expect(signInError(new Error("secret"))).not.toMatch(/secret/);
});
