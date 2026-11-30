/**
 * A mock of `@/graphql/client` with every name a tested module imports: the
 * first `mock.module` of a run fixes the names it exports, and a later file's
 * mock only changes their values.
 */
export const mockClient = (overrides: Record<string, unknown>) => ({
  cache: {},
  client: {},
  cacheRestored: Promise.resolve(),
  onAnswered: () => () => {},
  clearCache: async () => {},
  ...overrides,
});
