import type { SnapPoint } from "@expo/ui";
import {
  Box,
  Column,
  ModalBottomSheet,
  type ModalBottomSheetRef,
} from "@expo/ui/jetpack-compose";
import {
  animateContentSize,
  fillMaxHeight,
  fillMaxWidth,
  testID as testIDModifier,
} from "@expo/ui/jetpack-compose/modifiers";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Keyboard, type ViewProps } from "react-native";
import { onTap } from "@/components/native/jetpack-compose/on-tap";
import { dismissFocus } from "@/utils/focus";
import { EnsureHost } from "../host";
import { SheetToastHost } from "../toast";
import type { BottomSheetProps } from "./bottom-sheet";
import { useScreenFocused } from "./hooks/use-screen-focused";

// M3 has only partial/expanded: allow partial for a partial snap point only.
function shouldSkipPartiallyExpanded(
  snapPoints: SnapPoint[] | undefined,
): boolean {
  if (!snapPoints || snapPoints.length === 0) return false;
  return !snapPoints.some(
    (sp) =>
      sp === "half" ||
      (typeof sp === "object" && "fraction" in sp && sp.fraction < 1) ||
      (typeof sp === "object" && "height" in sp),
  );
}

// M3 sizes to content; `fillMaxHeight` makes `'full'` fill the viewport.
function shouldFillMaxHeight(snapPoints: SnapPoint[] | undefined): boolean {
  if (!snapPoints || snapPoints.length === 0) return false;
  return snapPoints.some(
    (sp) =>
      sp === "full" ||
      (typeof sp === "object" && "fraction" in sp && sp.fraction >= 1),
  );
}

const LockDragContext = createContext<(delta: 1 | -1) => void>(() => {});

/** @see `node_modules/@expo/ui/src/universal/BottomSheet/index.android.tsx` */
function BottomSheetRoot({
  children,
  isPresented,
  onDismiss,
  showDragIndicator = true,
  snapPoints,
  testID,
  modifiers,
  containerColor,
  scrimColor,
  expanded = false,
}: BottomSheetProps) {
  const { isLandscape } = useBreakpoint();
  // The sheet is a window of its own: left open, it covered the next tab.
  const shown = useScreenFocused() && isPresented;
  const sheetRef = useRef<ModalBottomSheetRef>(null);
  const [mount, setMount] = useState(shown);
  const [lockCount, setLockCount] = useState(0);
  // Stable, or `LockDrag` would re-count on every render.
  const trackLock = useCallback((delta: 1 | -1) => {
    setLockCount((count) => count + delta);
  }, []);

  // M3 leaves a half-open sheet under the keyboard; being modal, the field
  // that raised it is in this sheet.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      void sheetRef.current?.expand();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (expanded) void sheetRef.current?.expand();
  }, [expanded]);

  // A locked sheet can't be dragged open: half-open would hide its content.
  useEffect(() => {
    if (lockCount > 0) void sheetRef.current?.expand();
  }, [lockCount]);

  useEffect(() => {
    if (shown) {
      setMount(true);
      return;
    }
    let cancelled = false;
    sheetRef.current?.hide().then(() => {
      if (!cancelled) setMount(false);
    });
    return () => {
      cancelled = true;
    };
  }, [shown]);

  if (!mount) {
    return null;
  }

  return (
    <EnsureHost className="absolute" pointerEvents="none">
      <ModalBottomSheet
        ref={sheetRef}
        onDismissRequest={onDismiss}
        showDragHandle={showDragIndicator}
        skipPartiallyExpanded={shouldSkipPartiallyExpanded(snapPoints)}
        // Opened already raised, before the ref exists.
        initialFullyExpanded={expanded}
        sheetGesturesEnabled={lockCount === 0}
        modifiers={modifiers}
        containerColor={containerColor}
        scrimColor={scrimColor}
      >
        <Box modifiers={[fillMaxWidth()]}>
          <Column
            modifiers={[
              ...(testID ? [testIDModifier(testID)] : []),
              // Not `clickable`: as a parent it merged the sheet into one node.
              onTap(dismissFocus),
              fillMaxWidth(),
              // Animating a filled sheet's size fights M3's own resettle.
              // shortcut: landscape stands in for "the content fills the sheet";
              // key off the sheet's expanded state once @expo/ui exposes it.
              ...(shouldFillMaxHeight(snapPoints)
                ? [fillMaxHeight()]
                : isLandscape
                  ? []
                  : [animateContentSize()]),
            ]}
          >
            <LockDragContext.Provider value={trackLock}>
              {children}
            </LockDragContext.Provider>
          </Column>
          {/* Gone as the sheet starts to close: the root takes its toasts. */}
          {shown && <SheetToastHost />}
        </Box>
      </ModalBottomSheet>
    </EnsureHost>
  );
}

/**
 * Turns the sheet's drag off while mounted, for a control it must not drag
 * from (a slider thumb): M3 drags from anywhere. Scrim and back still dismiss.
 */
function LockDrag({ children }: ViewProps) {
  const trackLock = useContext(LockDragContext);

  useEffect(() => {
    trackLock(1);
    return () => trackLock(-1);
  }, [trackLock]);

  return children;
}

export const BottomSheet = Object.assign(BottomSheetRoot, { LockDrag });
