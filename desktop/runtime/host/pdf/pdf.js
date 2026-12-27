import path from "node:path";
import { utilityProcess } from "electron";

// Kept between pages of a chapter; quitting frees the document's memory.
const IDLE_MS = 60_000;

let engine = null;
let idle = null;
let nextId = 0;

const start = () => {
  const child = utilityProcess.fork(
    path.join(import.meta.dirname, "engine.js"),
  );
  const waiting = new Map();
  child.on("message", ({ id, result, error }) => {
    const { resolve, reject } = waiting.get(id);
    waiting.delete(id);
    if (error === undefined) resolve(result);
    else reject(new Error(error));
  });
  child.on("exit", () => {
    if (engine?.child === child) engine = null;
    for (const { reject } of waiting.values())
      reject(new Error("The PDF engine stopped"));
  });
  return { child, waiting };
};

const ask = (method, args) => {
  engine ??= start();
  const { child, waiting } = engine;
  clearTimeout(idle);
  idle = setTimeout(() => {
    engine = null;
    child.kill();
  }, IDLE_MS);
  const { promise, resolve, reject } = Promise.withResolvers();
  const id = ++nextId;
  waiting.set(id, { resolve, reject });
  child.postMessage({ id, method, args });
  return promise;
};

/** The runtime's `PdfRenderer` (see PdfRenderer.kt), on a file by its path. */
export const pdfPages = (args) => ask("pdfPages", args);
export const pdfSize = (args) => ask("pdfSize", args);
export const pdfRender = (args) => ask("pdfRender", args);
