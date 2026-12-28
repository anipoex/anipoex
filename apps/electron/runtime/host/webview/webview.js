import path from "node:path";
import { BaseWindow, session, WebContentsView } from "electron";
import { checkWindow } from "../check-window.js";
import {
  CONSOLE_LEVELS,
  dataUrl,
  toCookie,
  toElectronCookie,
  toFulfill,
  uaOverride,
  withHeaders,
} from "./protocol.js";

// Under the runtime's call timeout: an idle poll answers empty after this.
const POLL_MS = 20_000;
// A frame that went away never answers a script sent to it.
const REPLY_MS = 5_000;
const PRELOAD = path.join(import.meta.dirname, "../../../preload/webview.cjs");
// A common Android phone's, in CSS pixels.
const PHONE_SCREEN = {
  width: 412,
  height: 915,
  deviceScaleFactor: 2.625,
  mobile: true,
};
// Chromium's ERR_ABORTED: a stop or newer navigation, unreported on Android.
const ABORTED = -3;

const views = new Map();
// Chromium's causes for a cookie that is gone, not replaced by a newer one.
const DELETED = new Set(["explicit", "expired", "expired-overwrite"]);
let nextId = 0;
let shared = null;

const cookieKey = ({ name, value, domain, path }) =>
  [name, value, domain.replace(/^\./, ""), path].join("\t");

const isWebUrl = (url) =>
  ["http:", "https:"].includes(URL.parse(url ?? "")?.protocol);

const emit = (view, event) => {
  // Nothing before the runtime's first load: the initial blank page isn't its.
  if (view.closed || !view.loaded) return;
  view.queue.push(event);
  view.wake?.();
};

const live = (id) => {
  const view = views.get(id);
  if (!view || view.closed) throw new Error(`No WebView ${id}`);
  return view;
};

// One session for every WebView, as Android's CookieManager and storage are
// app-wide; apart from the app's own.
const partition = () => {
  if (shared) return shared;
  shared = session.fromPartition("webview");
  // A page nobody sees asks nobody: no permissions, no save dialogs.
  shared.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );
  shared.on("will-download", (_event, item) => item.cancel());
  // Android's CookieManager is the WebView's own store, so a cookie set after
  // load (a captcha's answer) is the runtime's at once: this event sends it.
  shared.cookies.on("changed", (_event, cookie, cause, removed) => {
    if (removed && !DELETED.has(cause)) return;
    const sent = removed
      ? { ...toCookie(cookie), expiresAt: 0 }
      : toCookie(cookie);
    for (const view of views.values())
      emit(view, { type: "cookies", cookies: [sent] });
  });
  // A frame's failure reaches did-fail-load; a sub-resource's only shows here.
  shared.webRequest.onErrorOccurred(
    ({ webContentsId, resourceType, url, error }) => {
      const view = [...views.values()].find(
        ({ contents }) =>
          !contents.isDestroyed() && contents.id === webContentsId,
      );
      if (
        view &&
        !["mainFrame", "subFrame"].includes(resourceType) &&
        // Aborted by a newer load, or an image blockImages refused: neither
        // is a failure on Android.
        !["net::ERR_ABORTED", "net::ERR_BLOCKED_BY_CLIENT"].includes(error)
      )
        emit(view, {
          type: "error",
          url,
          description: error,
          mainFrame: false,
        });
    },
  );
  return shared;
};

// Intercepts through the DevTools Fetch domain, not protocol.handle: a request
// forwarded from a handler reads as Sec-Fetch-Site "none" and fails Turnstile.
const cdp = async (view, method, params, sessionId) =>
  view.contents.debugger.sendCommand(
    method,
    params,
    // The page's own messages come with an empty session id, which it refuses.
    sessionId || undefined,
  );

const applySettings = (view, sessionId) => {
  const { userAgent, javaScriptEnabled } = view.settings;
  // A phone's user agent without touch or a phone's screen fails Turnstile.
  const phone = /Mobile/.test(userAgent ?? "");
  const send = (method, params = {}) => cdp(view, method, params, sessionId);
  return Promise.allSettled([
    // An empty one lifts the override: the browser's own, with its hints.
    send(
      "Emulation.setUserAgentOverride",
      userAgent ? uaOverride(userAgent) : { userAgent: "" },
    ),
    send("Emulation.setTouchEmulationEnabled", {
      enabled: phone,
      maxTouchPoints: phone ? 5 : undefined,
    }),
    phone
      ? send("Emulation.setDeviceMetricsOverride", PHONE_SCREEN)
      : send("Emulation.clearDeviceMetricsOverride"),
    send("Emulation.setScriptExecutionDisabled", {
      value: javaScriptEnabled === false,
    }),
  ]);
};

const setUpTarget = (view, sessionId) =>
  Promise.allSettled([
    cdp(view, "Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId),
    cdp(
      view,
      "Target.setAutoAttach",
      { autoAttach: true, waitForDebuggerOnStart: true, flatten: true },
      sessionId,
    ),
    applySettings(view, sessionId),
  ]);

// Every request waits for the runtime's `wvRespond`: a response, or null to
// send it as is.
const intercept = async (view, sessionId, paused) => {
  const { requestId: pausedId, request, frameId, resourceType } = paused;
  const send = (method, params = {}) =>
    cdp(view, method, { requestId: pausedId, ...params }, sessionId).catch(
      () => {},
    );
  if (!isWebUrl(request.url)) return send("Fetch.continueRequest");
  if (view.settings.blockImages && resourceType === "Image")
    return send("Fetch.failRequest", { errorReason: "BlockedByClient" });
  const requestId = ++view.nextRequest;
  const answer = new Promise((resolve) =>
    view.requests.set(requestId, resolve),
  );
  emit(view, {
    type: "request",
    requestId,
    url: request.url + (request.urlFragment ?? ""),
    method: request.method,
    headers: request.headers,
    mainFrame: resourceType === "Document" && frameId === view.mainFrameId,
  });
  const response = await answer;
  if (view.closed) return;
  if (!response)
    return send(
      "Fetch.continueRequest",
      withHeaders(request, view.settings.headers),
    );
  send("Fetch.fulfillRequest", toFulfill(response));
};

const debug = async (view) => {
  const debuggee = view.contents.debugger;
  debuggee.attach("1.3");
  debuggee.on("message", (_event, method, params, sessionId) => {
    if (method === "Fetch.requestPaused") intercept(view, sessionId, params);
    else if (method === "Target.attachedToTarget") {
      view.targets.add(params.sessionId);
      setUpTarget(view, params.sessionId).then(() =>
        cdp(
          view,
          "Runtime.runIfWaitingForDebugger",
          {},
          params.sessionId,
        ).catch(() => {}),
      );
    } else if (method === "Target.detachedFromTarget")
      view.targets.delete(params.sessionId);
  });
  view.mainFrameId = (
    await cdp(view, "Target.getTargetInfo", {})
  ).targetInfo.targetId;
  await setUpTarget(view, undefined);
};

// Every load starts with the runtime's settings and cookies (its
// CookieManager is the store all sources share).
const prepare = async (view, settings, cookies) => {
  view.settings = settings;
  view.loaded = true;
  // The runtime sends its whole store each time: set only what's missing.
  const held = new Set((await partition().cookies.get({})).map(cookieKey));
  await Promise.all([
    ...[undefined, ...view.targets].map((target) =>
      applySettings(view, target),
    ),
    ...(cookies ?? [])
      .filter((cookie) => !held.has(cookieKey(cookie)))
      .map((cookie) =>
        // Refused if a site couldn't set it either (a Secure cookie for http).
        partition()
          .cookies.set(toElectronCookie(cookie))
          .catch(() => {}),
      ),
  ]);
};

const watch = (view) => {
  const contents = view.contents;
  // A loaded document's URL is its data URL; the page and its origin are
  // the base URL's.
  const pageUrl = (url) =>
    url.startsWith("data:") && view.baseUrl ? view.baseUrl : url;
  contents.on(
    "did-start-navigation",
    ({ url, isMainFrame, isSameDocument }) => {
      if (isMainFrame && !isSameDocument)
        emit(view, { type: "pageStarted", url: pageUrl(url) });
    },
  );
  contents.on("did-finish-load", async () => {
    const url = pageUrl(contents.getURL());
    const cookies = isWebUrl(url)
      ? await partition()
          .cookies.get({ url })
          .catch(() => [])
      : [];
    emit(view, { type: "pageFinished", url, cookies: cookies.map(toCookie) });
  });
  contents.on(
    "did-fail-load",
    (_event, code, description, url, isMainFrame) => {
      if (code === ABORTED) return;
      emit(view, {
        type: "error",
        url,
        // As Android words it.
        description: `net::${description}`,
        mainFrame: isMainFrame,
      });
    },
  );
  contents.on("console-message", ({ level, message, sourceId, lineNumber }) =>
    emit(view, {
      type: "console",
      level: CONSOLE_LEVELS[level] ?? "log",
      message,
      source: sourceId,
      line: lineNumber,
    }),
  );
  contents.on("render-process-gone", (_event, { reason }) =>
    emit(view, {
      type: "gone",
      crashed: !["clean-exit", "killed", "oom"].includes(reason),
    }),
  );
  // The IPC can beat the store's change event: cookies the page set just
  // before a call go first.
  const afterCookies = (event) => {
    view.calls = (view.calls ?? Promise.resolve()).then(async () => {
      const cookies = await partition()
        .cookies.get({})
        .catch(() => []);
      emit(view, { type: "cookies", cookies: cookies.map(toCookie) });
      emit(view, event);
    });
  };
  // `ipc` hears this page only: each document's preload asks what to add to
  // it, then sends what the document posts there.
  contents.ipc.on("webview-setup", (event) => {
    const { interfaces = [], listeners = [], scripts = [] } = view.settings;
    const documentId = String(++view.nextDocument);
    // Only a document that can post is ever answered.
    if (listeners.length > 0) view.frames.set(documentId, event.senderFrame);
    event.returnValue = { documentId, interfaces, listeners, scripts };
  });
  contents.ipc.on("webview-js", (_event, name, method, args) => {
    const known = (view.settings.interfaces ?? []).some(
      (face) => face.name === name && face.methods.includes(method),
    );
    if (!known || !Array.isArray(args)) return;
    afterCookies({ type: "js", name, method, args: args.map(String) });
  });
  contents.ipc.on("webview-message", (_event, message) =>
    afterCookies({ ...message, type: "message" }),
  );
  contents.ipc.on("webview-result", (_event, id, value) =>
    view.replies.get(id)?.(value),
  );
};

const shelve = ({ window, page }) => {
  window.contentView.addChildView(page);
  const [width, height] = window.getContentSize();
  page.setBounds({ x: 0, y: 0, width, height });
};

export async function wvCreate() {
  const id = ++nextId;
  const window = new BaseWindow({ show: false });
  // Its own view, so it can move to a window the user sees.
  const page = new WebContentsView({
    webPreferences: {
      session: partition(),
      preload: PRELOAD,
      sandbox: true,
      contextIsolation: true,
      backgroundThrottling: false,
      // The preload in every frame, as Android adds its objects to them all.
      nodeIntegrationInSubFrames: true,
    },
  });
  const contents = page.webContents;
  contents.setAudioMuted(true);
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  const view = {
    id,
    window,
    page,
    contents,
    // Rewritten only when an extension asks: a doctored one fails bot checks.
    userAgent: contents.getUserAgent(),
    settings: {},
    baseUrl: null,
    queue: [],
    wake: null,
    closed: false,
    loaded: false,
    nextRequest: 0,
    requests: new Map(),
    targets: new Set(),
    nextDocument: 0,
    frames: new Map(),
    nextReply: 0,
    replies: new Map(),
    mainFrameId: null,
    check: null,
  };
  views.set(id, view);
  watch(view);
  shelve(view);
  // Emulation waits for a renderer, which a view gets with its first page.
  await contents.loadURL("about:blank");
  await debug(view);
  return { id, userAgent: view.userAgent };
}

/** `wvLoad`: answers once navigation starts; its progress comes as events. */
export async function wvLoad({ id, url, headers, settings, cookies }) {
  const view = live(id);
  // Never `file:` and the like: a page reading local files would hand them
  // to the extension.
  if (!isWebUrl(url) && !/^(about|data):/.test(url))
    throw new Error("Not a web URL");
  await prepare(view, settings, cookies);
  view.baseUrl = null;
  const { referer, ...rest } = Object.fromEntries(
    Object.entries(headers ?? {}).map(([name, value]) => [
      name.toLowerCase() === "referer" ? "referer" : name,
      value,
    ]),
  );
  view.contents
    .loadURL(url, {
      // Chromium drops a Referer in extraHeaders.
      httpReferrer: referer,
      extraHeaders: Object.entries(rest)
        .map(([name, value]) => `${name}: ${value}\n`)
        .join(""),
    })
    .catch(() => {});
  return null;
}

/** `wvLoadData`: `data` as the document of `baseUrl`, never fetched. */
export async function wvLoadData({
  id,
  baseUrl,
  data,
  mimeType,
  encoding,
  settings,
  cookies,
}) {
  const view = live(id);
  await prepare(view, settings, cookies);
  view.baseUrl = baseUrl || null;
  view.contents
    .loadURL(
      dataUrl(data, mimeType, encoding),
      view.baseUrl ? { baseURLForDataURL: view.baseUrl } : {},
    )
    .catch(() => {});
  return null;
}

const evaluateIn = async (view, frame, world, script) => {
  const id = ++view.nextReply;
  const { promise, resolve } = Promise.withResolvers();
  view.replies.set(id, resolve);
  const timer = setTimeout(resolve, REPLY_MS, "null");
  try {
    view.frames.get(frame).send("webview-evaluate", id, frame, world, script);
    return await promise;
  } catch {
    // Its frame is gone.
    return "null";
  } finally {
    clearTimeout(timer);
    view.replies.delete(id);
  }
};

/**
 * As Android's `evaluateJavascript`, never awaiting a promise: through the
 * debugger, since executeJavaScript awaits them. With `frame`, in the
 * document whose message had it.
 */
export async function wvEvaluate({ id, script, frame, world }) {
  const view = live(id);
  if (frame) return evaluateIn(view, frame, world, script);
  try {
    const { result, exceptionDetails } = await cdp(view, "Runtime.evaluate", {
      expression: script,
      returnByValue: true,
      awaitPromise: false,
    });
    // The debugger hands a function over as {}; Android gives null.
    return exceptionDetails || result.type === "function"
      ? "null"
      : (JSON.stringify(result.value) ?? "null");
  } catch {
    // A value the debugger can't hand over by value (a function, a window).
    return "null";
  }
}

export async function wvStop({ id }) {
  live(id).contents.stop();
  return null;
}

/**
 * `wvShow`: the page in a window for the user, for a check that wants a
 * click. Closing that window comes back as a `dismissed` event.
 */
export async function wvShow({ id }) {
  const view = live(id);
  if (view.check) return null;
  const url = view.baseUrl ?? view.contents.getURL();
  const host = URL.parse(url)?.host ?? "";
  const { window } = checkWindow(view.page, host, { ask: "" });
  view.check = window;
  window.once("ready-to-show", () => window.show());
  window.once("closed", () => {
    if (view.check !== window) return;
    view.check = null;
    shelve(view);
    emit(view, { type: "dismissed" });
  });
  return null;
}

export async function wvHide({ id }) {
  const view = live(id);
  const { check } = view;
  if (!check) return null;
  view.check = null;
  shelve(view);
  check.destroy();
  return null;
}

export async function wvDestroy({ id }) {
  const view = views.get(id);
  if (!view || view.closed) return null;
  views.delete(id);
  view.closed = true;
  view.check?.destroy();
  for (const resolve of view.requests.values()) resolve(null);
  view.contents.close();
  view.window.destroy();
  view.wake?.();
  return null;
}

/** For when the runtime stops: a new one never asks for its pages. */
export async function wvDestroyAll() {
  await Promise.all([...views.keys()].map((id) => wvDestroy({ id })));
}

/**
 * `wvEvents`: what's queued, or waits for something up to POLL_MS; `closed`
 * once destroyed (a pending poll still gets what was queued).
 */
export async function wvEvents({ id }) {
  const view = views.get(id);
  if (!view) return { events: [], closed: true };
  if (view.queue.length === 0 && !view.closed) {
    // A newer poll takes over; the older one answers empty.
    view.wake?.();
    await new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        view.wake = null;
        resolve();
      };
      const timer = setTimeout(done, POLL_MS);
      view.wake = done;
    });
  }
  const events = view.queue.splice(0);
  return { events, closed: view.closed };
}

export async function wvRespond({ id, requestId, response }) {
  const requests = views.get(id)?.requests;
  requests?.get(requestId)?.(response ?? null);
  requests?.delete(requestId);
  return null;
}
