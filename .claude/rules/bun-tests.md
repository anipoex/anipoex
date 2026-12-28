---
paths:
  - "apps/expo/src/**/*.test.ts"
  - "apps/expo/src/**/*.test.tsx"
---

# Bun tests

- A `mock.module` applies to the whole `bun test` run, not just its own file: two files that mock the same module differently break each other, depending on run order. Mock a shared module the same way everywhere, from one helper (`chapter-storage/chapter-storage.mock.ts`; `extensions/utils/extensions.mock.ts`, which takes each file's `runtime`; `graphql/client.mock.ts`; `utils/react-native.mock.ts`), and keep ids that don't collide between files, since observables in memory are shared too. The first mock of a run fixes the names a module exports: a later one only changes their values, so a name missing from the first fails as "Export named … not found". Values are live, so work a test leaves running (a stopped scan's read goes on) calls the next file's mocks: await it before the test ends (`turns.get("b")` in `library-scan.test.ts`'s Retry test).
