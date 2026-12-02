const { contextBridge, ipcRenderer } = require("electron");

// An extension's `addJavascriptInterface`s: fire-and-forget, since Android's
// return values aren't carried back.
for (const { name, methods } of ipcRenderer.sendSync("webview-interfaces"))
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
