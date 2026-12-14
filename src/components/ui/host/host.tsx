import { Host as HostBase, RNHostView as RNHostViewBase } from "@expo/ui";
import { useValue } from "@legendapp/state/react";
import { createContext, useContext } from "react";
import { Platform } from "react-native";
import { withUniwind } from "uniwind";
import { useMonochromeColors } from "@/hooks/use-theme";
import { themeMode$ } from "@/state/theme";
import { HostContent } from "./host-content";

export const HostRoot = withUniwind(HostBase);
export const RNHostViewRoot = withUniwind(RNHostViewBase);

const HostContext = createContext(false);
const RNHostViewContext = createContext(false);

export function useIsInsideHost() {
  return useContext(HostContext);
}

export function useIsInsideRNHostView() {
  return useContext(RNHostViewContext);
}

/** `@expo/ui`'s Host, tracked so our components know not to add another one. */
export function Host({
  children,
  ...props
}: React.ComponentProps<typeof HostRoot>) {
  const mode = useValue(themeMode$);
  const colorOverrides = useMonochromeColors();

  return (
    <HostContext.Provider value={true}>
      <HostRoot
        seedColorClassName="accent-primary"
        colorScheme={mode}
        // Android's Host takes it, though the universal props leave it out.
        {...{ colorOverrides }}
        {...props}
      >
        <HostContent>{children}</HostContent>
      </HostRoot>
    </HostContext.Provider>
  );
}

/** `@expo/ui`'s RNHostView, tracked so our components add a Host if needed. */
export function RNHostView(props: React.ComponentProps<typeof RNHostViewRoot>) {
  return (
    <RNHostViewContext.Provider value={true}>
      <RNHostViewRoot {...props} />
    </RNHostViewContext.Provider>
  );
}

/**
 * Marks a subtree as already inside a native host without rendering one, for
 * the components that mount `@expo/ui`'s own Host internally.
 */
export function HostBoundary({ children }: { children: React.ReactNode }) {
  return (
    <HostContext.Provider value={true}>
      <RNHostViewContext.Provider value={false}>
        {children}
      </RNHostViewContext.Provider>
    </HostContext.Provider>
  );
}

/** Ensures there's exactly one native Host boundary in the tree. */
export function EnsureHost(props: React.ComponentProps<typeof HostRoot>) {
  const isInsideHost = useIsInsideHost();
  const isInsideRNHostView = useIsInsideRNHostView();

  if ((isInsideHost && !isInsideRNHostView) || Platform.OS === "web") {
    return <>{props.children}</>;
  }

  return <Host {...props} />;
}

/** Ensures there's exactly one RNHostView boundary in the host tree. */
export function EnsureRNHostView(
  props: React.ComponentProps<typeof RNHostView>,
) {
  const isInsideHost = useIsInsideHost();
  const isInsideRNHostView = useIsInsideRNHostView();

  if (isInsideHost && !isInsideRNHostView && Platform.OS !== "web") {
    return <RNHostView {...props}>{props.children}</RNHostView>;
  }

  return props.children;
}
