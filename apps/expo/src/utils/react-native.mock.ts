/**
 * Every name a tested module imports: a run's first `mock.module` fixes the
 * names it exports, and a later file's mock only changes their values.
 */
export const mockReactNative = (overrides: Record<string, unknown>) => ({
  Platform: { OS: "ios", select: () => "" },
  Appearance: {},
  AccessibilityInfo: {
    isScreenReaderEnabled: async () => false,
    addEventListener: () => ({ remove: () => {} }),
  },
  AppState: { addEventListener: () => ({ remove: () => {} }) },
  ...overrides,
});
