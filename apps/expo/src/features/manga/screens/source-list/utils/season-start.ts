import type { InfoPopoverProps } from "@/components/ui/info-popover";

/**
 * The Sources header's line for a source that numbers on from earlier
 * seasons; none at offset 0.
 */
export function seasonStart(offset: number): InfoPopoverProps | undefined {
  if (offset <= 0) return undefined;
  const first = offset + 1;
  return {
    warning: `This season starts at chapter ${first}`,
    text: `Some sources keep counting from the earlier season, so chapter ${first} there is chapter 1 here.`,
    note: "To change it, use Chapter offset… in the source's menu.",
  };
}
