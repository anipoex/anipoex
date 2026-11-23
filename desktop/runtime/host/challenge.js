import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, session, WebContentsView } from "electron";

// Under the runtime's 2-minute call timeout, which counts the time spent here.
const SOLVE_MS = 60_000;
// shortcut: no signal tells a check that wants a click from one still
// running, so the window asks after this long (unaided ones pass in ~4 s);
// read the widget if Cloudflare ever exposes one.
const ASK_AFTER_MS = 15_000;
const POLL_MS = 500;
// A site's page stays loaded this long after its last request, then closes.
// Each holds ~60 MB: a scan that met 14 checks kept ~830 MB for 10 minutes.
const IDLE_MS = 3 * 60_000;
// The clearance's own session, apart from the app's: pages are sources' sites.
const PARTITION = "cloudflare";

const isWebUrl = (url) =>
  ["http:", "https:"].includes(URL.parse(url ?? "")?.protocol);

const toSetCookie = (cookie) =>
  [
    `${cookie.name}=${cookie.value}`,
    cookie.hostOnly ? null : `Domain=${cookie.domain}`,
    `Path=${cookie.path}`,
    cookie.expirationDate
      ? `Expires=${new Date(cookie.expirationDate * 1000).toUTCString()}`
      : null,
  ]
    .filter(Boolean)
    .join("; ");

// The solved site's page per host, to send its requests from: Cloudflare
// takes the clearance from that page's own fetch, not the main process's.
const pages = new Map();
// The solve under way per host whose page closed: a second one would
// destroy the first's window mid-fetch.
const reopening = new Map();

const keepPage = (host, window, site) => {
  const page = pages.get(host);
  if (page && page.window !== window && !page.window.isDestroyed())
    page.window.destroy();
  clearTimeout(page?.idle);
  const idle = setTimeout(() => {
    pages.delete(host);
    if (!window.isDestroyed()) window.destroy();
  }, IDLE_MS);
  pages.set(host, { window, site, idle });
};

// The note above the site, shared with iOS: it lives in the pod, which
// can't take files from outside it.
const BANNER = app.isPackaged
  ? path.join(process.resourcesPath, "challenge-banner.html")
  : fileURLToPath(
      new URL(
        "../../../modules/extension-runtime/ios/challenge-banner.html",
        import.meta.url,
      ),
    );
// How long the banner says it passed before the window hides.
const DONE_MS = 1_000;

/**
 * Solves a Cloudflare challenge in a window of its own session; resolves to
 * `{cookies, userAgent}`: the `Set-Cookie` values it earned for `url`, and
 * the user agent it solved as. Being let through with no clearance ends the
 * wait too.
 * It solves as the Electron it is: an Android user agent, or a Chrome one
 * without Chrome's client hints, looks spoofed, and the check then fails even
 * a person's click. The page stays, hidden, for `fetchThrough`.
 */
export async function solveChallenge({ url }) {
  if (!isWebUrl(url)) throw new Error("Not a web URL");
  const host = new URL(url).host;
  const cloudflare = session.fromPartition(PARTITION);
  await cloudflare.cookies.remove(url, "cf_clearance");
  const window = new BrowserWindow({
    show: false,
    width: 480,
    height: 760,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  window.loadFile(BANNER, { query: { host, skip: "" } }).catch(() => {});
  // The site gets its own view below the banner, so its page stays untouched.
  const site = new WebContentsView({
    webPreferences: {
      session: cloudflare,
      sandbox: true,
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });
  window.contentView.addChildView(site);
  // The banner's text wraps with the width: measure its height on each layout.
  let top = 0;
  const layout = async () => {
    top = await window.webContents
      .executeJavaScript(`document.querySelector("header").offsetHeight`)
      .catch(() => top);
    if (window.isDestroyed()) return;
    const [width, height] = window.getContentSize();
    site.setBounds({ x: 0, y: top, width, height: height - top });
  };
  window.webContents.on("did-finish-load", layout);
  window.on("resize", layout);
  // A view's page outlives its window unless closed.
  window.on("closed", () => site.webContents.close());
  site.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  // A challenge answers with an error; the site itself doesn't, whether it
  // was cleared or never challenged this browser.
  let status;
  site.webContents.on("did-navigate", (_event, _url, code) => {
    status = code;
  });
  const userAgent = site.webContents.getUserAgent();
  // A hidden window paints no frames and the check stalls without them, so
  // it shows at once: see-through, click-through and unfocused until it asks.
  window.setOpacity(0);
  window.setIgnoreMouseEvents(true);
  window.showInactive();
  try {
    site.webContents.loadURL(url).catch(() => {});
    const started = Date.now();
    let asked = false;
    for (const deadline = started + SOLVE_MS; Date.now() < deadline; ) {
      if (window.isDestroyed()) throw new Error("Cloudflare check closed");
      if (!asked && Date.now() - started > ASK_AFTER_MS) {
        asked = true;
        window.webContents
          .executeJavaScript(`document.body.dataset.state = "ask"`)
          .then(layout, () => {})
          .then(() => {
            if (window.isDestroyed()) return;
            window.setIgnoreMouseEvents(false);
            window.setOpacity(1);
            window.show();
          });
      }
      const cookies = await cloudflare.cookies.get({ url });
      const through = status < 400 && !site.webContents.isLoading();
      if (through || cookies.some(({ name }) => name === "cf_clearance")) {
        // Cloudflare reloads the page once cleared, and a script dies with it:
        // use the page once it's the site's.
        while (
          Date.now() < deadline &&
          (site.webContents.isLoading() ||
            site.webContents.getTitle() === "Just a moment...")
        )
          await new Promise((resolve) => setTimeout(resolve, 250));
        if (asked) {
          window.webContents
            .executeJavaScript(`document.body.dataset.done = ""`)
            .then(layout, () => {});
          setTimeout(() => window.isDestroyed() || window.hide(), DONE_MS);
        } else window.hide();
        keepPage(host, window, site);
        return { cookies: cookies.map(toSetCookie), userAgent };
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
    window.destroy();
    throw new Error("Cloudflare check timed out");
  } catch (error) {
    if (!window.isDestroyed() && pages.get(host)?.window !== window)
      window.destroy();
    throw error;
  }
}

// Runs in the site's page: a same-origin fetch, so the browser adds the
// cookies and headers it sends for the site. Bodies travel as base64.
async function pageFetch({ method, url, headers, body }) {
  const bytes = body
    ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
    : undefined;
  const response = await fetch(url, {
    method,
    headers,
    body: bytes,
    credentials: "include",
  });
  const data = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let i = 0; i < data.length; i += 0x8000)
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return {
    status: response.status,
    url: response.url,
    headers: [...response.headers],
    body: btoa(binary),
  };
}

// A page's fetch refuses these; the browser sends its own.
const FORBIDDEN = new Set([
  "cookie",
  "user-agent",
  "referer",
  "host",
  "connection",
  "accept-encoding",
  "content-length",
]);

/**
 * Sends a runtime request from the page that solved its site's challenge;
 * resolves to `{status, url, headers, body}`, the body in base64 and `url`
 * where its redirects ended.
 * Some sites take the clearance only from the browser itself, not from the
 * runtime's TLS fingerprint. The runtime's other cookies join the session's
 * store first.
 */
export async function fetchThrough({ method, url, headers, body }) {
  if (!isWebUrl(url)) throw new Error("Not a web URL");
  const host = new URL(url).host;
  // Closed while idle: solving again reopens it, once for all the requests
  // that find it closed together.
  if (!pages.get(host) || pages.get(host).window.isDestroyed()) {
    if (!reopening.has(host))
      reopening.set(
        host,
        solveChallenge({ url }).finally(() => reopening.delete(host)),
      );
    await reopening.get(host);
  }
  const page = pages.get(host);
  keepPage(host, page.window, page.site);
  const cloudflare = session.fromPartition(PARTITION);
  const known = new Set(
    (await cloudflare.cookies.get({ url })).map(({ name }) => name),
  );
  const cookie =
    headers.find(([name]) => name.toLowerCase() === "cookie")?.[1] ?? "";
  for (const pair of cookie.split(";")) {
    const [name, ...value] = pair.trim().split("=");
    if (name && !known.has(name))
      await cloudflare.cookies.set({ url, name, value: value.join("=") });
  }
  const sent = headers.filter(([name]) => !FORBIDDEN.has(name.toLowerCase()));
  const reply = await page.site.webContents.executeJavaScript(
    `(${pageFetch})(${JSON.stringify({ method, url, headers: sent, body })})`,
  );
  return {
    ...reply,
    // fetch already decoded the body, so its encoding and length would lie.
    headers: reply.headers.filter(
      ([name]) => !["content-encoding", "content-length"].includes(name),
    ),
  };
}
