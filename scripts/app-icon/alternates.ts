/**
 * Alternate icon candidates, 1024 SVGs in docs/app-icon/alternates.
 * Fills only on a flat opaque field; see docs/app-icon.md.
 */
import fs from "node:fs";
import path from "node:path";

// The main icon's dark look (`CONFIG` in build.ts).
const BG = "#221131";
const MAGENTA = "#f0509a";
const PALE = "#f5f1ff";
const NIGHT = [BG, "#3e1f5a"];

const f = (n: number) => +n.toFixed(1);

/** A domino mask's outline, symmetric about x 512: lobes, bridge, nose notch. */
const MASK =
  "M120 392C150 330 250 290 340 292C420 294 470 330 512 330C554 330 604 294 684 292" +
  "C774 290 874 330 904 392C914 412 900 430 884 440C860 540 790 612 690 612" +
  "C600 612 556 562 534 534Q512 506 490 534C468 562 424 612 334 612" +
  "C234 612 164 540 140 440C124 430 110 412 120 392Z";

/** The mask's left half, its cut at the gap between the stems rounded off. */
const LEFT_HALF =
  "M120 392C150 330 250 290 340 292C412 294 456 323 476 329Q494 334 494 354V504" +
  "Q494 524 482 540C460 570 420 612 334 612C234 612 164 540 140 440C124 430 110 412 120 392Z";

/** Round eye holes, the bowls of the a and the p. */
const EYE_L = "M258 456a76 76 0 1 0 152 0a76 76 0 1 0 -152 0Z";
const EYE_R = "M614 456a76 76 0 1 0 152 0a76 76 0 1 0 -152 0Z";

/** Pupils glancing up and to the right, inside the eye holes. */
const pupils = (fill: string) =>
  `<circle cx="352" cy="440" r="36" fill="${fill}"/><circle cx="708" cy="440" r="36" fill="${fill}"/>`;

/** Mirrors an absolute M/L/C/Q/V/Z path about x 512. */
function mirror(d: string) {
  let cmd = "";
  let i = 0;
  return d.replace(/[MLCQVZ]|-?\d+(\.\d+)?/g, (t) => {
    if (/[A-Z]/.test(t)) {
      cmd = t;
      i = 0;
      return t;
    }
    const x = cmd !== "V" && i++ % 2 === 0;
    return `${x ? f(1024 - Number(t)) : t} `;
  });
}

/** A ribbon from `top` down to a V notch at `bottom`, points softened. */
function ribbon(
  cx: number,
  w: number,
  top: number,
  bottom: number,
  notch: number,
) {
  const h = w / 2;
  const r = 10;
  return (
    `M${cx - h} ${top}H${cx + h}V${bottom - r}Q${cx + h} ${bottom} ${cx + h - r} ${bottom - r * 0.6}` +
    `L${cx + 6} ${bottom - notch + 4}Q${cx} ${bottom - notch} ${cx - 6} ${bottom - notch + 4}` +
    `L${cx - h + r} ${bottom - r * 0.6}Q${cx - h} ${bottom} ${cx - h} ${bottom - r}Z`
  );
}

const svg = (stops: string[], body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${stops[0]}"/><stop offset="1" stop-color="${stops[1]}"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/>${body}</svg>\n`;

/**
 * "ap" only hinted: one mask split by the gap between the letters' stems, its
 * eyes the bowls, the p's ribbon hanging beside the cut.
 */
function mask(
  left: string,
  right: string,
  opts: { slit: boolean; pupils?: string },
) {
  const tie = `<path d="${ribbon(576, 92, 420, 850, 52)}" fill="${right}"/>`;
  // Unsplit and two-toned: the colors meet in a short blend at the bridge.
  const fuse = `<linearGradient id="fuse" x1="0" x2="1"><stop offset=".42" stop-color="${left}"/><stop offset=".58" stop-color="${right}"/></linearGradient>`;
  const body = opts.slit
    ? `<path fill-rule="evenodd" d="${LEFT_HALF}${EYE_L}" fill="${left}"/>` +
      `<path fill-rule="evenodd" d="${mirror(LEFT_HALF)}${EYE_R}" fill="${right}"/>`
    : `<path fill-rule="evenodd" d="${MASK}${EYE_L}${EYE_R}" fill="${left === right ? left : "url(#fuse)"}"/>`;
  return (
    `<defs>${fuse}</defs><g transform="translate(0 -40)">${tie}${body}` +
    `${opts.pupils ? pupils(opts.pupils) : ""}</g>`
  );
}

const MARKS: Record<string, string> = {
  // E · Abstract mask: reads as a mask; "ap" is the split, the eyes and the tie.
  E1: svg(NIGHT, mask(PALE, MAGENTA, { slit: true })),
  // E2: one color, no split: the most abstract.
  E2: svg(NIGHT, mask(MAGENTA, MAGENTA, { slit: false })),
  // E4: unsplit, white fusing into magenta at the bridge.
  E4: svg(NIGHT, mask(PALE, MAGENTA, { slit: false })),
  // E6, E7: pupils, so the mask has someone behind it.
  E6: svg(NIGHT, mask(PALE, MAGENTA, { slit: true, pupils: PALE })),
  E7: svg(NIGHT, mask(PALE, MAGENTA, { slit: false, pupils: PALE })),
};

const dir = path.join(import.meta.dirname, "../../docs/app-icon/alternates");
for (const file of fs.readdirSync(dir))
  if (file.endsWith(".svg") && !(file.slice(0, -4) in MARKS))
    fs.rmSync(path.join(dir, file));
for (const [name, markup] of Object.entries(MARKS))
  fs.writeFileSync(path.join(dir, `${name}.svg`), markup);
console.log(Object.keys(MARKS).join(" "));
