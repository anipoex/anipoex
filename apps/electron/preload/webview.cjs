const { contextBridge, ipcRenderer, webFrame } = require("electron");

// Every frame, as on Android: its document asks for what the extension added.
const { documentId, interfaces, listeners, scripts } =
  ipcRenderer.sendSync("webview-setup");
const allowed = ({ origins }) => new RegExp(origins).test(self.origin);

// An extension's `addJavascriptInterface`s: fire-and-forget, since Android's
// return values aren't carried back.
for (const { name, methods } of interfaces)
  contextBridge.exposeInMainWorld(
    name,
    Object.fromEntries(
      methods.map((method) => [
        method,
        (...args) => {
          ipcRenderer.send("webview-js", name, method, args.map(String));
        },
      ]),
    ),
  );

// An isolated world shares the page's DOM and none of its JavaScript. Ids
// from 1000 are free: Electron keeps 999 for this preload.
const worlds = new Map();
const worldId = (name) => {
  if (!worlds.has(name)) worlds.set(name, 1000 + worlds.size);
  return worlds.get(name);
};

// Both give a promise, though the script itself runs at once.
const run = (world, code) =>
  world
    ? webFrame.executeJavaScriptInIsolatedWorld(worldId(world), [{ code }])
    : webFrame.executeJavaScript(code);

// Serialized into the page, so it uses only its arguments.
const addListener = (name, post) => {
  const target = new EventTarget();
  target.postMessage = (message) => post(String(message));
  target.onmessage = null;
  globalThis[name] = target;
};

for (const listener of listeners.filter(allowed)) {
  const { name, world } = listener;
  const post = (message) =>
    ipcRenderer.send("webview-message", {
      name,
      world,
      message,
      origin: self.origin,
      mainFrame: self === top,
      frame: documentId,
    });
  if (world) {
    const key = `${name}Post`;
    contextBridge.exposeInIsolatedWorld(worldId(world), key, post);
    const args = [name, key].map((text) => JSON.stringify(text));
    run(world, `(${addListener})(${args[0]}, globalThis[${args[1]}])`);
  } else
    contextBridge.executeInMainWorld({ func: addListener, args: [name, post] });
}

for (const { source, world, atEnd } of scripts.filter(allowed)) {
  const start = () => run(world, source).catch(() => {});
  if (atEnd) addEventListener("DOMContentLoaded", start, { once: true });
  else start();
}

// A reply to a document that posted; a newer one in its frame leaves it be.
ipcRenderer.on("webview-evaluate", async (_event, id, frame, world, script) => {
  const value =
    frame === documentId
      ? await Promise.race([
          run(world, script).catch(() => null),
          // Android gives a promise as {}, without waiting for it.
          new Promise((resolve) => setTimeout(resolve, 0, {})),
        ])
      : null;
  ipcRenderer.send("webview-result", id, JSON.stringify(value) ?? "null");
});
