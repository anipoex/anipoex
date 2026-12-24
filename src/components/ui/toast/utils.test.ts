import { afterEach, expect, it, mock } from "bun:test";
import { mockReactNative } from "@/utils/react-native.mock";

mock.module("react-native", () => mockReactNative({}));

const { setSnackbarHost, showSnackbar } = await import("./utils");

type Result = "actionPerformed" | "dismissed";

function fakeHost() {
  const shown: { message: string; answer: (result: Result) => void }[] = [];
  return {
    shown,
    showSnackbar: ({ message }: { message: string }) =>
      new Promise<Result>((answer) => shown.push({ message, answer })),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

afterEach(() => setSnackbarHost(null));

it("moves an unanswered snackbar to the next host, and runs its action once", async () => {
  const sheet = fakeHost();
  const root = fakeHost();
  const onAction = mock(() => {});
  setSnackbarHost(sheet);
  showSnackbar({ message: "Removed", actionLabel: "Undo", onAction });

  // The sheet closes: Compose answers for the snackbar it dropped.
  setSnackbarHost(null);
  sheet.shown[0].answer("dismissed");
  await settle();
  setSnackbarHost(root);
  expect(root.shown.map((each) => each.message)).toEqual(["Removed"]);

  root.shown[0].answer("actionPerformed");
  await settle();
  expect(onAction).toHaveBeenCalledTimes(1);
});

it("doesn't show an answered snackbar again", async () => {
  const sheet = fakeHost();
  const root = fakeHost();
  setSnackbarHost(sheet);
  showSnackbar({ message: "Saved" });
  sheet.shown[0].answer("dismissed");
  await settle();
  setSnackbarHost(root);
  expect(root.shown).toEqual([]);
});

it("keeps one raised with no host for the next", () => {
  const root = fakeHost();
  showSnackbar({ message: "Offline" });
  setSnackbarHost(root);
  expect(root.shown.map((each) => each.message)).toEqual(["Offline"]);
});
