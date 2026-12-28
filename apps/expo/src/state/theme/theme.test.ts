import { expect, mock, test } from "bun:test";
import { mockReactNative } from "@/utils/react-native.mock";
import { familyTheme } from "./constants";

const setTheme = mock((_: string) => {});
const setColorScheme = mock((_: string) => {});
let osScheme: "light" | "dark" = "light";
let notifyOS = () => {};

// Stubs for everything the store touches that needs a device: the OS scheme,
// the persistence plugin and Uniwind's setter. `THEME_FAMILIES` is real.
mock.module("react-native", () =>
  mockReactNative({
    Appearance: {
      getColorScheme: () => osScheme,
      setColorScheme,
      addChangeListener: (listener: () => void) => {
        notifyOS = listener;

        return { remove: () => {} };
      },
    },
  }),
);
mock.module("../observable-persist", () => ({
  ObservablePersist: class {
    getTable = () => undefined;
    getMetadata = () => undefined;
    set = () => {};
    setMetadata = () => {};
    deleteTable = () => {};
    deleteMetadata = () => {};
  },
}));
mock.module("uniwind", () => ({ Uniwind: { setTheme } }));
mock.module("panelui-native", () => ({}));
const { settings$ } = await import("@/state/settings");
await import("./theme");

test("resolves `system` to the default family's own light theme", () => {
  expect(setTheme).toHaveBeenLastCalledWith("violet");
});

test("hands `system` to Uniwind for the family it can resolve itself", () => {
  settings$.theme.family.set("ink");

  expect(setTheme).toHaveBeenLastCalledWith("system");
});

test("resolves `system` to the custom family's own dark theme", () => {
  osScheme = "dark";
  notifyOS();
  settings$.theme.family.set("moon");

  expect(setTheme).toHaveBeenLastCalledWith("moon-dark");
});

test("follows the OS while the custom family is on `system`", () => {
  osScheme = "light";
  notifyOS();

  expect(setTheme).toHaveBeenLastCalledWith("moon");
});

test("an explicit mode wins over the OS", () => {
  settings$.theme.preference.set("dark");

  expect(setTheme).toHaveBeenLastCalledWith("moon-dark");
  // Uniwind leaves a custom family unpinned, so the store pins it.
  expect(setColorScheme).toHaveBeenLastCalledWith("dark");
});

test("keeps the mode when the family changes", () => {
  settings$.theme.family.set("ink");

  expect(setTheme).toHaveBeenLastCalledWith("dark");
});

test("on web, a custom family's dark half also gets `dark` for `dark:`", async () => {
  const { Platform } = await import("react-native");
  const toggle = mock((_: string, __: boolean) => {});
  Object.assign(globalThis, {
    window: {},
    document: { documentElement: { style: {}, classList: { toggle } } },
  });
  Platform.OS = "web";

  try {
    settings$.theme.family.set("moon");
    expect(setTheme).toHaveBeenLastCalledWith("moon-dark");
    expect(toggle).toHaveBeenLastCalledWith("dark", true);

    settings$.theme.preference.set("light");
    expect(toggle).toHaveBeenLastCalledWith("dark", false);
  } finally {
    Platform.OS = "ios";
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "document");
  }
});

test("familyTheme picks the family's half for the mode", () => {
  expect(familyTheme("moon", "dark")).toBe("moon-dark");
  expect(familyTheme("grass", "light")).toBe("grass");
  expect(familyTheme("default", "dark")).toBe("violet-dark");
  expect(familyTheme("ink", "dark")).toBe("dark");
  expect(familyTheme("gone", "light")).toBe("violet");
});
