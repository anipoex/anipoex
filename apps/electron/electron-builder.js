import { readFileSync } from "node:fs";

// The same version as app.config.ts: the release tag, else app.json's.
const { expo } = JSON.parse(
  readFileSync(new URL("../expo/app.json", import.meta.url), "utf8"),
);
const version = process.env.RELEASE_TAG?.replace(/^v/, "") ?? expo.version;

export default {
  appId: "app.anipoex.desktop",
  productName: "Anipoex",
  extraMetadata: { productName: "Anipoex", version },
  files: [
    "!**/*.test.js",
    "!electron-builder.js",
    // The same engine again, for pages that can't load a .wasm.
    "!node_modules/@hyzyla/pdfium/dist/*.base64*",
  ],
  mac: {
    target: [{ target: "dmg", arch: ["arm64"] }],
    identity: null,
    // biome-ignore lint/suspicious/noTemplateCurlyInString: an electron-builder macro
    artifactName: "anipoex-${version}-${arch}.${ext}",
  },
  win: { target: [{ target: "nsis", arch: ["x64"] }] },
  nsis: {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: an electron-builder macro
    artifactName: "anipoex-${version}-${arch}-setup.${ext}",
  },
  extraResources: [
    { from: "../expo/dist", to: "web" },
    {
      from: "../../packages/extension-runtime/jvm/build/install/extension-runtime",
      to: "server",
    },
    { from: "../../packages/extension-runtime/jvm/build/jre", to: "jre" },
    {
      from: "../../packages/extension-runtime/ios/challenge-banner.html",
      to: "challenge-banner.html",
    },
  ],
};
