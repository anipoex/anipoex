import { readFile, stat } from "node:fs/promises";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import { encodePng } from "./png.js";

// Its own process: PDFium, the engine behind Android's PdfRenderer, blocks
// while it draws and holds the whole document.
const library = PDFiumLibrary.init();

// The last document: a chapter's pages come one call at a time.
let open = null;

const load = async (path) => {
  const { size, mtimeMs } = await stat(path);
  const key = `${path}\t${size}\t${mtimeMs}`;
  if (open?.key === key) return open.document;
  open?.document.destroy();
  open = null;
  const document = await (await library).loadDocument(await readFile(path));
  open = { key, document };
  return document;
};

const withPage = async ({ path, index }, use) => {
  const page = (await load(path)).getPage(index);
  try {
    return await use(page);
  } finally {
    page.close();
  }
};

const METHODS = {
  pdfPages: async ({ path }) => (await load(path)).getPageCount(),
  pdfSize: (args) =>
    withPage(args, (page) => {
      const { originalWidth, originalHeight } = page.getOriginalSize();
      return [originalWidth, originalHeight];
    }),
  pdfRender: ({ width, height, ...args }) =>
    withPage(args, async (page) => {
      const { data } = await page.render({
        width,
        height,
        transparent: true,
        renderFormFields: true,
        render: async (image) => encodePng(image),
      });
      return Buffer.from(data).toString("base64");
    }),
};

// One at a time, as they share the open document.
let last = Promise.resolve();
process.parentPort.on("message", ({ data: { id, method, args } }) => {
  last = last
    .then(() => METHODS[method](args))
    .then(
      (result) => process.parentPort.postMessage({ id, result }),
      (error) =>
        process.parentPort.postMessage({
          id,
          error: String(error?.message ?? error),
        }),
    );
});
