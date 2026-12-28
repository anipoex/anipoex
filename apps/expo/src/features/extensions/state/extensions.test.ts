import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
} from "bun:test";
import type { Extension } from "../utils/extension";
import type { Repo } from "../utils/repo";

const GOOD: Repo = {
  baseUrl: "https://good",
  name: "Good",
  signingKey: "k1",
  indexUrl: "https://good/repo.json",
  legacy: true,
};
const BAD: Repo = {
  baseUrl: "https://bad",
  name: "Bad",
  signingKey: "k2",
  indexUrl: "https://bad/repo.json",
  legacy: true,
};

const INDEX = [
  {
    name: "Tachiyomi: Foo",
    pkg: "pkg.foo",
    apk: "foo.apk",
    lang: "en",
    code: 1,
    version: "1.4.1",
    nsfw: 0,
    sources: [{ name: "Foo", lang: "en", id: "1", baseUrl: "" }],
  },
];

const install = mock(async (_apkUrl: string, _key: string) => ({}));
const installed = mock(async () => [
  {
    pkg: "pkg.local",
    name: "Local",
    version: "1.4.9",
    lib: 14,
    signingKey: "k3",
    sources: [],
  },
]);
const toastError = mock((_label: string) => {});

mock.module("../runtime", () => ({
  isRuntimeAvailable: false,
  runtime: { install, installed, uninstall: mock(async () => {}) },
}));
mock.module("@/components/ui/toast", () => ({
  toast: Object.assign(() => {}, { error: toastError }),
}));
// Not a mock of "./repos": Bun keeps a module mock for the whole run, so
// repos.test.ts would get it whenever it runs after this file.
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable = () => undefined;
    getMetadata = () => undefined;
    set = () => {};
    setMetadata = () => {};
    deleteTable = () => {};
    deleteMetadata = () => {};
  },
}));

const realFetch = globalThis.fetch;

let hold: Promise<void> | undefined;
const fetched: string[] = [];
const fakeFetch = (async (url: string) => {
  fetched.push(url);
  await hold;
  return url.startsWith("https://good")
    ? Response.json(INDEX)
    : new Response("", { status: 500 });
}) as unknown as typeof fetch;
// Before the import: with another file's desktop mock live, the launch check
// loads the repos as the module loads.
globalThis.fetch = fakeFetch;

const { settings$ } = await import("@/state/settings");
settings$.extensions.repos.set([BAD, GOOD]);
afterAll(() => settings$.extensions.repos.set([]));

const {
  extensions$,
  extensionOperations$,
  installed$,
  installedLoaded$,
  installExtension,
  installExtensions,
  loadExtensions,
  refreshInstalled,
  updateAllExtensions,
  updateCount,
} = await import("./extensions");

beforeEach(() => {
  install.mockClear();
  installed.mockClear();
  toastError.mockClear();
  fetched.length = 0;
  hold = undefined;
  extensionOperations$.set({});
  globalThis.fetch = fakeFetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("loadExtensions", () => {
  it("keeps what is installed and what the reachable repo lists", async () => {
    await loadExtensions();
    expect(
      extensions$
        .peek()
        .map((e) => e.id)
        .sort(),
    ).toEqual(["pkg.foo", "pkg.local"]);
    expect(toastError).toHaveBeenCalledWith("Couldn't load Bad");
  });
});

describe("loadExtensions offline", () => {
  it("doesn't toast a repo that never answered until the network is known", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Network request failed");
    }) as unknown as typeof fetch;
    // Fake, so the delayed toast fires here and not in a later file's mock.
    jest.useFakeTimers();
    try {
      await loadExtensions();
      expect(toastError).not.toHaveBeenCalledWith("Couldn't load Bad");
      jest.advanceTimersByTime(6_000);
      expect(toastError).toHaveBeenCalledWith("Couldn't load Bad");
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("loadExtensions failures", () => {
  it("keeps the previous list when an installed entry can't be read", async () => {
    await loadExtensions();
    const before = extensions$.peek();
    installed.mockImplementationOnce(
      async () => [{ pkg: "pkg.broken" }] as never,
    );
    await loadExtensions();
    expect(extensions$.peek()).toEqual(before);
    expect(toastError).toHaveBeenCalled();
  });

  it("keeps the installed list when the runtime fails", async () => {
    await loadExtensions();
    installed.mockImplementationOnce(async () => {
      throw new Error("boom");
    });
    await loadExtensions();
    expect(toastError).toHaveBeenCalledWith("boom");
    expect(installed$.peek().map((e) => e.pkg)).toEqual(["pkg.local"]);
    expect(extensions$.peek().some((e) => e.id === "pkg.local")).toBe(true);
  });
});

describe("loadExtensions quiet", () => {
  const silenced = async (run: () => Promise<void>) => {
    const real = console.warn;
    console.warn = mock(() => {});
    await run();
    console.warn = real;
  };

  it("changes nothing and doesn't toast when a repo fails", async () => {
    await loadExtensions();
    toastError.mockClear();
    const before = extensions$.peek();
    await silenced(() => loadExtensions({ quiet: true }));
    expect(extensions$.peek()).toBe(before);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("keeps the installed list when the runtime fails", async () => {
    await loadExtensions();
    globalThis.fetch = (async () =>
      Response.json(INDEX)) as unknown as typeof fetch;
    installed.mockImplementationOnce(async () => {
      throw new Error("starting");
    });
    await silenced(() => loadExtensions({ quiet: true }));
    expect(installed$.peek().map((e) => e.pkg)).toEqual(["pkg.local"]);
    expect(toastError).not.toHaveBeenCalledWith("starting");
  });

  it("counts the updates once every read succeeds", async () => {
    globalThis.fetch = (async () =>
      Response.json(INDEX)) as unknown as typeof fetch;
    installed.mockImplementationOnce(async () => [
      {
        pkg: "pkg.foo",
        name: "Foo",
        version: "1.4.0",
        lib: 14,
        signingKey: "k1",
        sources: [],
      },
    ]);
    await loadExtensions({ quiet: true });
    expect(updateCount()).toBe(1);
  });

  it("doesn't drop a load started before it when it fails", async () => {
    let release = () => {};
    hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    extensions$.set([]);
    const earlier = loadExtensions();
    await new Promise((resolve) => setTimeout(resolve, 0));
    hold = undefined;
    installed.mockImplementationOnce(async () => {
      throw new Error("starting");
    });
    await silenced(() => loadExtensions({ quiet: true }));
    release();
    await earlier;
    expect(extensions$.peek().some((e) => e.id === "pkg.local")).toBe(true);
  });
});

describe("loadExtensions races", () => {
  it("keeps the newest load when an older one finishes last", async () => {
    let release = () => {};
    hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    installed.mockImplementationOnce(async () => []);
    const stale = loadExtensions();
    await new Promise((resolve) => setTimeout(resolve, 0));
    hold = undefined;
    await loadExtensions();
    release();
    await stale;
    expect(extensions$.peek().some((e) => e.id === "pkg.local")).toBe(true);
  });
});

describe("updateAllExtensions", () => {
  const pending = (id: string): Extension => ({
    id,
    name: id,
    initials: "XX",
    language: { code: "en", name: "English" },
    version: "1.0.0",
    latestVersion: "1.1.0",
    installed: true,
    apkUrl: `https://good/${id}.apk`,
    signingKey: "k1",
  });

  it("installs one at a time and reloads once", async () => {
    extensions$.set([pending("pkg.a"), pending("pkg.b")]);
    let active = 0;
    let overlap = false;
    install.mockImplementation(async () => {
      overlap ||= active > 0;
      active++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return {};
    });
    const updating = updateAllExtensions();
    // Both rows show progress right away, the queued one included.
    expect(extensionOperations$["pkg.b"].peek()).toBe("updating");
    await updating;
    expect(extensionOperations$.peek()).toEqual({});
    install.mockImplementation(async () => ({}));
    expect(install).toHaveBeenCalledTimes(2);
    expect(overlap).toBe(false);
    expect(installed).toHaveBeenCalledTimes(1);
    expect(fetched.filter((u) => u.startsWith("https://good"))).toHaveLength(1);
  });
});

describe("installExtension", () => {
  it("exposes progress while the install is in flight", async () => {
    await loadExtensions();
    let release: () => void = () => {};
    install.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({});
        }),
    );

    const pending = installExtension("pkg.foo");
    expect(extensionOperations$["pkg.foo"].peek()).toBe("installing");
    release();
    await pending;
    expect(extensionOperations$["pkg.foo"].peek()).toBeUndefined();
  });

  it("runs once for the same id and passes apkUrl and signingKey", async () => {
    await loadExtensions();
    const apkUrl = extensions$.peek().find((e) => e.id === "pkg.foo")?.apkUrl;
    await Promise.all([
      installExtension("pkg.foo"),
      installExtension("pkg.foo"),
    ]);
    expect(install).toHaveBeenCalledTimes(1);
    expect(install).toHaveBeenCalledWith(apkUrl, "k1");
  });

  it("installs from the repo signed with the key a sync names", async () => {
    // Both repos list pkg.foo; the catalog offers the first one's (Bad).
    globalThis.fetch = (async () =>
      Response.json(INDEX)) as unknown as typeof fetch;
    await loadExtensions();
    await installExtensions(["pkg.foo"], { "pkg.foo": "k1" });
    expect(install).toHaveBeenCalledTimes(1);
    const [apkUrl, key] = install.mock.calls[0];
    expect(apkUrl.startsWith("https://good")).toBe(true);
    expect(key).toBe("k1");
  });

  it("toasts instead of installing an extension with no apk", async () => {
    await loadExtensions();
    await installExtension("pkg.local");
    expect(install).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalled();
  });
});

describe("installed$", () => {
  it("is marked loaded once read", async () => {
    await refreshInstalled();
    expect(installedLoaded$.peek()).toBe(true);
  });

  it("follows a successful install", async () => {
    await loadExtensions();
    installed.mockImplementationOnce(async () => [
      {
        pkg: "pkg.foo",
        name: "Foo",
        version: "1.4.1",
        lib: 14,
        signingKey: "k1",
        sources: [],
      },
    ]);
    await installExtension("pkg.foo");
    expect(installed$.peek().map((e) => e.pkg)).toEqual(["pkg.foo"]);
  });

  it("keeps the old list when the runtime fails", async () => {
    await refreshInstalled();
    installed.mockImplementationOnce(async () => {
      throw new Error("boom");
    });
    const warn = mock(() => {});
    const real = console.warn;
    console.warn = warn;
    await refreshInstalled();
    console.warn = real;
    expect(warn).toHaveBeenCalled();
    expect(installed$.peek().map((e) => e.pkg)).toEqual(["pkg.local"]);
  });

  it("a failed refresh still marks the list loaded", async () => {
    installedLoaded$.set(false);
    installed.mockImplementationOnce(async () => {
      throw new Error("boom");
    });
    const real = console.warn;
    console.warn = mock(() => {});
    await refreshInstalled();
    console.warn = real;
    expect(installedLoaded$.peek()).toBe(true);
  });
});
