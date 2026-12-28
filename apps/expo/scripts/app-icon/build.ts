/**
 * Writes every app icon, splash and favicon asset, and their colors in app.json.
 * @see docs/app-icon.md
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { layers, type MarkColors } from "./mark";

type Look = "light" | "dark";

interface Background {
  /** Top-to-bottom gradient stops: color and offset. */
  stops: [string, number][];
}

interface Config {
  ink: Record<Look, MarkColors>;
  background: Record<Look, Background>;
  /** The mark's size in the iOS, desktop and fallback icons. */
  scale: number;
  splash: { light: string; dark: string; imageWidth: number };
  android: { look: Look; scale: number };
  desktop: Look;
  favicon: Look;
  icon: Look;
}

const ROOT = path.resolve(import.meta.dirname, "../..");
const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ICTOOL =
  "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool";

const CONFIG: Config = {
  // The mark's colors per look. The light ribbon is a deeper magenta:
  // #f0509a gave 2.6:1 on the light background, #c81e6e keeps 4:1.
  ink: {
    light: { a: "#2a1f40", p: "#c81e6e" },
    dark: { a: "#f5f1ff", p: "#f0509a" },
  },
  // Kept near-flat so the ribbon's tail stays 3:1 or more at the bottom.
  background: {
    light: {
      stops: [
        ["#fcfaff", 0],
        ["#ebdffc", 1],
      ],
    },
    dark: {
      stops: [
        ["#221131", 0],
        ["#3e1f5a", 1],
      ],
    },
  },
  scale: 1.15,
  splash: { light: "#FCFAFF", dark: "#221131", imageWidth: 120 },
  // Android's adaptive icon has no dark variant: it takes one look.
  android: { look: "dark", scale: 0.72 },
  // The look of the desktop icon, the favicon and the fallback icon.png.
  desktop: "dark",
  favicon: "dark",
  icon: "dark",
};

const svg = (
  body: string,
  {
    w = 1024,
    h = 1024,
    view = `0 0 ${w} ${h}`,
    defs = "",
  }: { w?: number; h?: number; view?: string; defs?: string } = {},
) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${view}">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>\n`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-icon-"));
/** Rasterizes SVG markup with headless Chrome, which keeps transparency. */
function png(out: string, markup: string, w: number, h = w) {
  const html = path.join(tmp, "page.html");
  fs.writeFileSync(
    html,
    `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style>${markup}`,
  );
  const file = path.join(ROOT, out);
  fs.rmSync(file, { force: true });
  // Chrome sometimes exits 2 ("Teardown watchdog expired") after writing the
  // screenshot, so success is the file, not the exit code.
  const run = spawnSync(CHROME, [
    "--headless=new",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--default-background-color=00000000",
    `--window-size=${w},${h}`,
    `--screenshot=${file}`,
    `file://${html}`,
  ]);
  if (!fs.existsSync(file)) {
    throw new Error(`Chrome wrote no ${out}:\n${run.stderr}`);
  }
  console.log(out);
}
function write(out: string, text: string) {
  fs.writeFileSync(path.join(ROOT, out), text);
  console.log(out);
}

function background(look: Look, id: string) {
  const { stops } = CONFIG.background[look];
  return {
    defs: `<linearGradient id="${id}v" x1="0" y1="0" x2="0" y2="1">${stops.map(([c, at]) => `<stop offset="${at}" stop-color="${c}"/>`).join("")}</linearGradient>`,
    body: `<rect width="1024" height="1024" fill="url(#${id}v)"/>`,
  };
}

/**
 * The flat mark over a soft shadow; iOS gets glass and shadow from Liquid
 * Glass, so only the raster icons draw the shadow.
 */
function mark(look: Look, scale: number, id: string) {
  const L = layers(CONFIG.ink[look], "big", scale);
  const S = layers({ a: "#000", p: "#000" }, "big", scale);
  const defs = `<filter id="${id}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${(18 * scale).toFixed(1)}"/></filter>`;
  const shadow = `<g filter="url(#${id}b)" opacity="${look === "dark" ? 0.6 : 0.26}" transform="translate(0 ${(18 * scale).toFixed(1)})">${S.a}${S.p}</g>`;
  return { defs, body: `${shadow}${L.a}${L.p}` };
}

/** Background and mark, the background scaled into the square `box`. */
function composite(
  look: Look,
  {
    box = [0, 0, 1024],
    scale = 1,
    id,
  }: { box?: [number, number, number]; scale?: number; id: string },
) {
  const B = background(look, `${id}B`);
  const M = mark(look, scale, `${id}M`);
  const [x, y, s] = box;
  return {
    defs: B.defs + M.defs,
    bg: `<g transform="translate(${x} ${y}) scale(${s / 1024})">${B.body}</g>`,
    mark: M.body,
  };
}

const srgb = (hex: string) =>
  `srgb:${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(5)).join(",")},1.00000`;
const first = (look: Look) => CONFIG.background[look].stops[0][0];
const second = (look: Look) => CONFIG.background[look].stops[1][0];

const ios = layers(CONFIG.ink.light, "big", CONFIG.scale);
write("assets/expo.icon/Assets/a.svg", svg(ios.a));
write("assets/expo.icon/Assets/p.svg", svg(ios.p));
for (const look of ["light", "dark"] as const) {
  const B = background(look, look);
  png(
    `assets/expo.icon/Assets/background-${look}.png`,
    svg(B.body, { defs: B.defs }),
    1024,
  );
}
// Tinted and clear take a layer's luminance: the light ink (a near-black a)
// vanished on their dark backgrounds.
const TINTED_WHITE = {
  appearance: "tinted",
  value: { solid: "extended-gray:1.00000,1.00000" },
};
const shownIn = (look: Look) => [
  { value: look === "light" ? 1 : 0 },
  { appearance: "dark", value: look === "dark" ? 1 : 0 },
  { appearance: "tinted", value: 0 },
];
const darkFill = (color: string) => [
  { appearance: "dark", value: { solid: srgb(color) } },
  TINTED_WHITE,
];
write(
  "assets/expo.icon/icon.json",
  `${JSON.stringify(
    {
      "fill-specializations": [
        { value: { solid: srgb(second("light")) } },
        { appearance: "dark", value: { solid: srgb(second("dark")) } },
      ],
      groups: [
        {
          name: "ap",
          layers: [
            {
              name: "a",
              "image-name": "a.svg",
              glass: true,
              "fill-specializations": darkFill(CONFIG.ink.dark.a),
            },
            {
              name: "p",
              "image-name": "p.svg",
              glass: true,
              "fill-specializations": darkFill(CONFIG.ink.dark.p),
            },
          ],
          shadow: { kind: "neutral", opacity: 0.5 },
          translucency: { enabled: true, value: 0.5 },
        },
        {
          name: "background",
          layers: [
            {
              name: "background-dark",
              "image-name": "background-dark.png",
              glass: false,
              "opacity-specializations": shownIn("dark"),
            },
            {
              name: "background-light",
              "image-name": "background-light.png",
              glass: false,
              "opacity-specializations": shownIn("light"),
            },
          ],
          shadow: { kind: "none", opacity: 0 },
          translucency: { enabled: false, value: 0 },
        },
      ],
      "supported-platforms": { circles: ["watchOS"], squares: "shared" },
    },
    null,
    2,
  )}\n`,
);

const icon = composite(CONFIG.icon, { id: "i", scale: CONFIG.scale });
png(
  "assets/images/icon.png",
  svg(icon.bg + icon.mark, { defs: icon.defs }),
  1024,
);

// Android's adaptive background is a 108 dp canvas showing its middle 72 dp:
// the background is drawn there, with room for the launcher's parallax.
const { look: androidLook, scale: androidScale } = CONFIG.android;
const androidFill = second(androidLook);
const and = composite(androidLook, {
  id: "g",
  box: [140, 140, 744],
  scale: androidScale,
});
png(
  "assets/images/android-icon-background.png",
  svg(`<rect width="1024" height="1024" fill="${androidFill}"/>${and.bg}`, {
    defs: and.defs,
  }),
  1024,
);
png(
  "assets/images/android-icon-foreground.png",
  svg(and.mark, { defs: and.defs }),
  1024,
);
const mono = layers({ a: "#ffffff", p: "#ffffff" }, "big", androidScale);
png("assets/images/android-icon-monochrome.png", svg(mono.a + mono.p), 1024);

// The status bar icon: the small mark in white, its longer side 20 of 24 dp.
const stat = layers({ a: "#ffffff", p: "#ffffff" }, "small");
const sg = stat.geom;
const statSide = (Math.max(sg.right - sg.left, sg.desc - sg.top) * 24) / 20;
const statX = (sg.left + sg.right) / 2 + sg.tx - statSide / 2;
const statY = (sg.top + sg.desc) / 2 + sg.ty - statSide / 2;
for (const [density, px] of Object.entries({
  mdpi: 24,
  hdpi: 36,
  xhdpi: 48,
  xxhdpi: 72,
  xxxhdpi: 96,
}))
  png(
    `modules/local-notifications/android/src/main/res/drawable-${density}/ic_stat_notification.png`,
    svg(stat.a + stat.p, {
      w: px,
      h: px,
      view: `${statX} ${statY} ${statSide} ${statSide}`,
    }),
    px,
  );

// The favicon: the small mark, without the shadow, which blurs at 48 px.
const fav = background(CONFIG.favicon, "f");
const small = layers(CONFIG.ink[CONFIG.favicon], "small");
png(
  "assets/images/favicon.png",
  svg(
    `<clipPath id="fc"><rect width="1024" height="1024" rx="229"/></clipPath><g clip-path="url(#fc)">${fav.body}${small.a}${small.p}</g>`,
    { w: 48, h: 48, view: "0 0 1024 1024", defs: fav.defs },
  ),
  48,
);

// Splash: cropped to the mark, so the plugin's imageWidth is the mark's width.
const plain = layers(CONFIG.ink.light);
const k = plain.geom;
const box = `${k.left + k.tx} ${k.top + k.ty} ${k.right - k.left} ${k.desc - k.top}`;
const sw = 600;
const sh = Math.round((sw * (k.desc - k.top)) / (k.right - k.left));
const darkPlain = layers(CONFIG.ink.dark);
png(
  "assets/images/splash-icon.png",
  svg(plain.a + plain.p, { w: sw, h: sh, view: box }),
  sw,
  sh,
);
png(
  "assets/images/splash-icon-dark.png",
  svg(darkPlain.a + darkPlain.p, { w: sw, h: sh, view: box }),
  sw,
  sh,
);

// macOS doesn't mask icons: an 824 pt rounded square on the 1024 canvas, with
// its own shadow (Apple's macOS icon grid).
const mac = composite(CONFIG.desktop, {
  id: "m",
  box: [100, 100, 824],
  scale: (824 / 1024) * CONFIG.scale,
});
const macDefs = `<filter id="ms" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-opacity=".28"/></filter><clipPath id="mc"><rect x="100" y="100" width="824" height="824" rx="185"/></clipPath>`;
png(
  "../electron/build/icon.png",
  svg(
    `<rect x="100" y="100" width="824" height="824" rx="185" fill="${first(CONFIG.desktop)}" filter="url(#ms)"/><g clip-path="url(#mc)">${mac.bg}${mac.mark}</g>`,
    { defs: mac.defs + macDefs },
  ),
  1024,
);

// app.json: the splash colors and Android's adaptive fill follow CONFIG.
const appJsonPath = path.join(ROOT, "app.json");
const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));
appJson.expo.android.adaptiveIcon.backgroundColor = androidFill.toUpperCase();
const splash = appJson.expo.plugins.find(
  (p: unknown) => Array.isArray(p) && p[0] === "expo-splash-screen",
)[1];
splash.backgroundColor = CONFIG.splash.light;
splash.imageWidth = CONFIG.splash.imageWidth;
splash.dark.backgroundColor = CONFIG.splash.dark;
fs.writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);
execFileSync(
  "bunx",
  [
    "biome",
    "format",
    "--write",
    appJsonPath,
    path.join(ROOT, "assets/expo.icon/icon.json"),
  ],
  {
    cwd: ROOT,
    stdio: "ignore",
  },
);
console.log("app.json");

// Renders the iOS icon the way the system does, in every appearance.
if (fs.existsSync(ICTOOL)) {
  const out = path.join(os.tmpdir(), "app-icon-preview");
  fs.mkdirSync(out, { recursive: true });
  for (const rendition of [
    "Default",
    "Dark",
    "TintedLight",
    "TintedDark",
    "ClearLight",
    "ClearDark",
  ]) {
    execFileSync(
      ICTOOL,
      [
        path.join(ROOT, "assets/expo.icon"),
        "--export-image",
        "--output-file",
        path.join(out, `${rendition}.png`),
        "--platform",
        "iOS",
        "--rendition",
        rendition,
        "--width",
        "256",
        "--height",
        "256",
        "--scale",
        "1",
        "--tint-color",
        "0.8",
        "--tint-strength",
        "0.75",
      ],
      { stdio: "ignore" },
    );
  }
  console.log(`iOS previews: ${out}`);
}

fs.rmSync(tmp, { recursive: true });
