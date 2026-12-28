/**
 * Every name a tested module imports: a run's first `mock.module` fixes the
 * names it exports, and a later file's mock only changes their values.
 */
export const mockClient = (overrides: Record<string, unknown>) => ({
  cache: {},
  client: {},
  cacheRestored: Promise.resolve(),
  onAnswered: () => () => {},
  clearCache: async () => {},
  ...overrides,
});
