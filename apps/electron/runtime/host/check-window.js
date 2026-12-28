import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow } from "electron";

// The note above the page, shared with iOS: it lives in the pod, which
// can't take files from outside it.
const BANNER = app.isPackaged
  ? path.join(process.resourcesPath, "challenge-banner.html")
  : fileURLToPath(
      new URL(
        "../../../../packages/extension-runtime/ios/challenge-banner.html",
        import.meta.url,
      ),
    );

/**
 * A hidden window for a site's check: `page`, its own view, below a note on
 * why it opened. `layout` fits both again once the note's text changes.
 */
export const checkWindow = (page, host, query) => {
  const window = new BrowserWindow({
    show: false,
    width: 480,
    height: 760,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  window
    .loadFile(BANNER, { query: { host, skip: "", ...query } })
    .catch(() => {});
  window.contentView.addChildView(page);
  // The banner's text wraps with the width: measure its height on each layout.
  let top = 0;
  const layout = async () => {
    top = await window.webContents
      .executeJavaScript(`document.querySelector("header").offsetHeight`)
      .catch(() => top);
    if (window.isDestroyed()) return;
    const [width, height] = window.getContentSize();
    page.setBounds({ x: 0, y: top, width, height: height - top });
  };
  window.webContents.on("did-finish-load", layout);
  window.on("resize", layout);
  return { window, layout };
};
