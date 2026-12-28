import { useState } from "react";

/** A Sub that opens on entering its screen and closes on leaving it. */
export function useFollowOpen(focused: boolean) {
  // The chevron toggles it in between.
  const [open, setOpen] = useState(focused);
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    setOpen(focused);
  }
  return [open, setOpen] as const;
}
