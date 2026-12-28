import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  app,
  BrowserWindow,
  ipcMain,
  net,
  protocol,
  session,
  shell,
} from "electron";
import { fetchThrough, solveChallenge } from "../runtime/host/challenge.js";
import { renderImage } from "../runtime/host/graphics.js";
import { jsClose, jsCreate, jsEvaluate } from "../runtime/host/javascript.js";
import { pdfPages, pdfRender, pdfSize } from "../runtime/host/pdf/pdf.js";
import {
  wvCreate,
  wvDestroy,
  wvDestroyAll,
  wvEvaluate,
  wvEvents,
  wvHide,
  wvLoad,
  wvLoadData,
  wvRespond,
  wvShow,
  wvStop,
} from "../runtime/host/webview/webview.js";
import { startSidecar } from "../runtime/sidecar.js";
import { ANILIST_SITE, authRedirect } from "./auth.js";
import { registerDownloads } from "./downloads.js";
import { registerFolder } from "./folder.js";
import { writeNativeExport } from "./native-export.js";
import { coverHeaders } from "./requests/covers.js";
import {
  PAGE_SCHEME,
  pageStore,
  servePage,
  stageArgs,
  unpackArgs,
  unpackedArgs,
} from "./requests/pages.js";
import { resolveAsset } from "./requests/serve.js";
import { sendTracker, trackerAllowed } from "./requests/trackers.js";
import { installUpdate } from "./update.js";

// Packaged, electron-builder puts them in Resources; in development they
// come from Metro and the Gradle build.
const BUILD = path.join(
  import.meta.dirname,
  "../../../packages/extension-runtime/jvm/build",
);
const PATHS = app.isPackaged
  ? {
      web: path.join(process.resourcesPath, "web"),
      server: path.join(process.resourcesPath, "server"),
      jre: path.join(process.resourcesPath, "jre"),
    }
  : {
      web: path.join(import.meta.dirname, "../../expo/dist"),
      server: path.join(BUILD, "install/extension-runtime"),
      jre: path.join(BUILD, "jre"),
    };
const APP_URL = app.isPackaged
  ? "app://anipoex/"
  : (process.env.ANIPOEX_URL ?? "http://localhost:8081");
const BUNDLED_JAVA = path.join(
  PATHS.jre,
  process.platform === "win32" ? "bin/java.exe" : "bin/java",
);
const JAVA = existsSync(BUNDLED_JAVA) ? BUNDLED_JAVA : "java";
// The renderer may only reach RuntimeApi through these.
const METHODS = new Set([
  "install",
  "installed",
  "uninstall",
  "search",
  "chapters",
  "mangaWebUrl",
  "getDns",
  "setDns",
  "challengedHosts",
  "pages",
  "stagePage",
  "pack",
  "dropStage",
  "unpack",
  "unpacked",
]);

// Not `URL.origin`: a custom scheme's origin is the opaque "null", which
// every `data:` or `about:` frame shares.
const originOf = (url) => {
  const parsed = URL.parse(url ?? "");
  return parsed && `${parsed.protocol}//${parsed.host}`;
};
const APP_ORIGIN = originOf(APP_URL);
// Only web links leave: `file:` or a custom scheme would open local files.
const openInBrowser = (url) => {
  if (["http:", "https:"].includes(URL.parse(url ?? "")?.protocol))
    shell.openExternal(url);
};

// macOS draws the page under the hidden title bar: this pads the content below
// it and lets that strip drag the window.
const TITLE_BAR_CSS = `
  body { box-sizing: border-box; padding-top: env(titlebar-area-height, 0px); }
  body::before {
    content: ""; position: fixed; inset: 0 0 auto;
    height: env(titlebar-area-height, 0px); -webkit-app-region: drag;
  }
`;
// A second launch would start a second sidecar on the same extension files.
const PRIMARY = app.requestSingleInstanceLock();
if (!PRIMARY) app.quit();

// Before `ready`: standard and secure give it origins, fetch, CORS, storage.
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
  // Source pages load through it: an `<img>` can't send the source's headers.
  {
    scheme: PAGE_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);

app.whenReady().then(() => {
  // `quit` is async, so `ready` can still reach the instance that is leaving.
  if (!PRIMARY) return;
  // A packaged app takes build/icon.png from electron-builder; `electron .`
  // shows Electron's own.
  if (!app.isPackaged) {
    app.dock?.setIcon(path.join(import.meta.dirname, "../build/icon.png"));
  }
  // `net.fetch` of the file sets the Content-Type from its extension.
  protocol.handle("app", (request) => {
    const file = resolveAsset(PATHS.web, new URL(request.url).pathname);
    return file
      ? net.fetch(pathToFileURL(file).toString())
      : new Response("Not found", { status: 404 });
  });

  const extensions = path.join(app.getPath("userData"), "extensions");
  const sidecar = startSidecar({
    java: JAVA,
    args: [
      "-Xmx512m",
      "-XX:+ExitOnOutOfMemoryError",
      `-Xbootclasspath/a:${path.join(PATHS.server, "boot/jul-shim.jar")}`,
      "-cp",
      path.join(PATHS.server, "lib", "*"),
      "anipoex.server.MainKt",
      extensions,
    ],
    logFile: path.join(extensions, "server.log"),
    // What the JVM lacks, we lend: a browser, a modern JS engine, a canvas,
    // a PDF engine.
    host: {
      solveChallenge,
      fetch: fetchThrough,
      jsCreate,
      jsEvaluate,
      jsClose,
      renderImage,
      pdfPages,
      pdfSize,
      pdfRender,
      wvCreate,
      wvLoad,
      wvLoadData,
      wvEvaluate,
      wvStop,
      wvShow,
      wvHide,
      wvDestroy,
      wvEvents,
      wvRespond,
    },
    // A WebView answers to the JVM that made it; a restarted one never asks.
    onStop: wvDestroyAll,
  });
  app.on("will-quit", () => sidecar.stop());

  // Headers go on the cover's own <img> request: main never fetches a URL
  // the renderer picks.
  const covers = coverHeaders();
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ["http://*/*", "https://*/*"] },
    ({ resourceType, url, requestHeaders }, callback) =>
      callback({
        requestHeaders:
          resourceType === "image"
            ? covers.apply(url, requestHeaders)
            : requestHeaders,
      }),
  );

  // Only what `pages` returned is served, never a URL the renderer picks.
  const pages = pageStore();
  protocol.handle(PAGE_SCHEME, (request) =>
    servePage(
      pages,
      request.url,
      async ({ sourceId, url, imageUrl, index }) => {
        const reply = await sidecar.call("image", {
          sourceId,
          url,
          imageUrl,
          index,
        });
        if (reply.error !== undefined) throw new Error(reply.error);
        return reply.result;
      },
    ),
  );

  ipcMain.handle("runtime", async (event, method, args) => {
    if (originOf(event.senderFrame?.url) !== APP_ORIGIN || !METHODS.has(method))
      return { error: "Not allowed" };
    const check = {
      stagePage: (args) => stageArgs(pages, args),
      unpack: unpackArgs,
      unpacked: unpackedArgs,
    }[method];
    if (check) {
      const checked = check(args);
      if (checked.error) return checked;
      args = checked.args;
    }
    const reply = await sidecar.call(method, args ?? {});
    if (method === "installed") covers.learnSources(reply?.result);
    if (method === "search") covers.learnCovers(args?.sourceId, reply?.result);
    if (method === "pages" && reply?.result)
      return { result: pages.rewrite(args.sourceId, reply.result) };
    if ((method === "unpack" || method === "unpacked") && reply?.result)
      return { result: pages.rewriteFiles(reply.result) };
    return reply;
  });

  // The two Device Flow endpoints: GitHub serves them without CORS.
  const GITHUB_URLS = new Set([
    "https://github.com/login/device/code",
    "https://github.com/login/oauth/access_token",
  ]);
  ipcMain.handle("github", async (event, url, body) => {
    if (
      originOf(event.senderFrame?.url) !== APP_ORIGIN ||
      !GITHUB_URLS.has(url)
    )
      return { error: "not_allowed" };
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body ?? {}),
      });
      return await res.json();
    } catch {
      return { error: "offline" };
    }
  });

  ipcMain.handle("tracker", (event, url, init) => {
    if (
      originOf(event.senderFrame?.url) !== APP_ORIGIN ||
      !trackerAllowed(url, init?.method)
    )
      throw new Error("not_allowed");
    return sendTracker(url, init);
  });

  let signInWindow;
  ipcMain.handle("sign-in", (event, url) => {
    if (
      originOf(event.senderFrame?.url) !== APP_ORIGIN ||
      originOf(url) !== ANILIST_SITE
    )
      return null;
    if (signInWindow) {
      signInWindow.focus();
      return null;
    }
    return new Promise((resolve) => {
      signInWindow = new BrowserWindow({
        parent: window,
        width: 520,
        height: 760,
        webPreferences: { contextIsolation: true, sandbox: true },
      });
      // The redirect is never loaded: its URL holds the token or the error.
      const stopOnRedirect = (navigation) => {
        if (!navigation.isMainFrame || !authRedirect(navigation.url)) return;
        navigation.preventDefault();
        resolve(navigation.url);
        signInWindow.close();
      };
      signInWindow.webContents.on("will-redirect", stopOnRedirect);
      signInWindow.webContents.on("will-navigate", stopOnRedirect);
      signInWindow.on("closed", () => {
        signInWindow = undefined;
        resolve(null);
      });
      signInWindow.loadURL(url);
    });
  });

  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    ...(process.platform === "darwin" && {
      titleBarStyle: "hidden",
      titleBarOverlay: true,
    }),
    webPreferences: {
      preload: path.join(import.meta.dirname, "../preload/app.cjs"),
      contextIsolation: true,
      sandbox: true,
    },
  });
  // Other sites open in the browser, so the preload's bridge runs only on ours.
  window.webContents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (originOf(url) === APP_ORIGIN) return;
    event.preventDefault();
    openInBrowser(url);
  });
  app.on("second-instance", () => {
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  ipcMain.on("scan-progress", (event, fraction) => {
    if (originOf(event.senderFrame?.url) !== APP_ORIGIN) return;
    if (typeof fraction === "number") window.setProgressBar(fraction);
  });
  ipcMain.handle("install-update", (event, url) => {
    if (originOf(event.senderFrame?.url) !== APP_ORIGIN)
      throw new Error("Not allowed");
    return installUpdate(url, (fraction) =>
      event.sender.send("update-progress", fraction),
    );
  });
  ipcMain.handle("native-export", (event, text) => {
    if (originOf(event.senderFrame?.url) !== APP_ORIGIN)
      throw new Error("Not allowed");
    writeNativeExport(app.getPath("userData"), text);
  });
  registerFolder(
    ipcMain,
    window,
    (event) => originOf(event.senderFrame?.url) === APP_ORIGIN,
  );
  registerDownloads(
    ipcMain,
    (event) => originOf(event.senderFrame?.url) === APP_ORIGIN,
    {
      appRoot: app.getPath("userData"),
      packedDir: path.join(extensions, "cache/packed"),
    },
  );
  window.webContents.on("dom-ready", () => {
    if (process.platform === "darwin")
      window.webContents.insertCSS(TITLE_BAR_CSS);
  });
  window.loadURL(APP_URL);
  // The app is this window: hidden ones (kept pages, JS engine) don't count.
  window.on("closed", () => app.quit());
});
