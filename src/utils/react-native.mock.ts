/**
 * A mock of `react-native` with every name a tested module imports: the first
 * `mock.module` of a run fixes the names it exports, and a later file's mock
 * only changes their values.
 */
export const mockReactNative = (overrides: Record<string, unknown>) => ({
  Platform: { OS: "ios", select: () => "" },
  Appearance: {},
  AppState: { addEventListener: () => ({ remove: () => {} }) },
  ...overrides,
});
