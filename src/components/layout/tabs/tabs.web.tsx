import { useValue } from "@legendapp/state/react";
import {
  TabList,
  TabSlot as TabSlotBase,
  Tabs as TabsBase,
  TabTrigger,
} from "expo-router/ui";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { cn } from "panelui-native/utils/cn";
import { NavRail } from "panelui-web/nav-rail";
import { withUniwind } from "uniwind";
import { ScanCover } from "@/features/manga/components/scan-cover";
import { ROUTES } from "./constants";
import { Dock } from "./dock";
import { useRailFold } from "./hooks/use-rail-fold";
import { Rail } from "./rail";
import { RouteSync, route$ } from "./route-sync";

const TabsRoot = withUniwind(TabsBase);
const TabSlot = withUniwind(TabSlotBase);
const HIDDEN = { display: "none" } as const;
// With the default `initialRoute`, a second switch replaced the browser entry.
const TAB_OPTIONS = { backBehavior: "history" } as const;

/** The NavRail from md, the dock below it; neither in the reader. */
export function Tabs() {
  const wide = useBreakpoint().isAtLeast("md");
  const reading = useValue(() => route$.pathname.get().endsWith("/reader"));
  const framed = wide && !reading;
  const fold = useRailFold();

  // One tree at every width: the slot keeps its place, so crossing md
  // remounts no screen. No drawer: below md the dock replaces the rail.
  return (
    <NavRail.Provider
      {...fold}
      mobileBreakpoint="0px"
      className="min-h-0 flex-1"
    >
      <TabsRoot
        options={TAB_OPTIONS}
        className={cn("flex-1 flex-row", framed && "gap-2 p-2")}
      >
        {/* Before the rail and the dock, which read what it writes. */}
        <RouteSync />
        {wide && <Rail className={cn(reading && "hidden")} />}
        <NavRail.Inset
          className={cn("bg-muted/30", !framed && "rounded-none ring-0")}
        >
          <TabSlot className="flex-1" />
        </NavRail.Inset>
        {!wide && <Dock className={cn(reading && "hidden")} />}
        <ScanCover />
        {/* expo-router reads the tabs only from triggers in a TabList. */}
        <TabList style={HIDDEN}>
          {ROUTES.map(({ name, href }) => (
            <TabTrigger key={name} name={name} href={href} />
          ))}
        </TabList>
      </TabsRoot>
    </NavRail.Provider>
  );
}
