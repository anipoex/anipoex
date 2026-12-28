const UNITS: Record<string, string> = { m: "minute", h: "hour", d: "day" };

/** A source's drawn shorthand in words: `+12` "12 new", `c.12` "chapter 12", `2d` "2 days ago". */
export const spoken = (text: string) => {
  const count = /^([+-])(\d+)$/.exec(text);
  if (count) return `${count[2]} ${count[1] === "+" ? "new" : "behind"}`;
  const chapter = /^c\.(.+?)(\?)?$/.exec(text);
  if (chapter)
    return `chapter ${chapter[1]}${chapter[2] ? ", numbers in doubt" : ""}`;
  const age = /^(\d+)([mhd])$/.exec(text);
  if (age) return `${age[1]} ${UNITS[age[2]]}${age[1] === "1" ? "" : "s"} ago`;
  return text === "now" ? "just now" : text;
};
