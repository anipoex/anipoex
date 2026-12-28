import type { LegendListRef } from "@legendapp/list/react";
import * as LegendListModule from "@legendapp/list/react";
import { LegendList } from "@legendapp/list/react";
import {
  createContext,
  type ReactNode,
  type Ref,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";
import { View, type ViewStyle } from "react-native";
import Reanimated from "react-native-reanimated";
import type { AnimatedLegendListProps } from "./animated-legend-list";
import { useStuck } from "./hooks/use-stuck";

type ItemLayoutAnimation =
  AnimatedLegendListProps<unknown>["itemLayoutAnimation"];

// Untyped in the package; the same helpers its reanimated integration uses.
const { POSITION_OUT_OF_VIEW, peek$, useArr$, useStateContext } = (
  LegendListModule as unknown as {
    internal: {
      POSITION_OUT_OF_VIEW: number;
      peek$: (ctx: unknown, key: string) => unknown;
      useArr$: (keys: string[]) => unknown[];
      useStateContext: () => {
        viewRefs: Map<number, { current: unknown }>;
        state: {
          scrollingTo?: unknown;
          positions: number[];
          props: { data: unknown; stickyHeaderIndicesArr: number[] };
        };
      };
    };
  }
).internal;

const ItemLayoutAnimationContext =
  createContext<ItemLayoutAnimation>(undefined);

interface PositionViewProps {
  id: number;
  horizontal?: boolean;
  style: ViewStyle;
  refView: Ref<View>;
  children?: ReactNode;
}

interface StickyPositionViewProps extends PositionViewProps {
  stickyHeaderConfig?: { offset?: number };
}

/**
 * Not the package's AnimatedLegendList: its react-native-web scroller leaves
 * rows blank on a fast scroll.
 */
export function AnimatedLegendList<T>({
  itemLayoutAnimation,
  ...props
}: AnimatedLegendListProps<T> & { ref?: Ref<LegendListRef> }) {
  return (
    <ItemLayoutAnimationContext value={itemLayoutAnimation}>
      <LegendList
        {...(props as React.ComponentProps<typeof LegendList<T>>)}
        {...{
          positionComponentInternal: PositionView,
          stickyPositionComponentInternal: StickyPositionView,
        }}
      />
    </ItemLayoutAnimationContext>
  );
}

function PositionView({
  id,
  horizontal,
  style,
  refView,
  children,
}: PositionViewProps) {
  const ctx = useStateContext();
  const layout = useContext(ItemLayoutAnimationContext);
  const [position = POSITION_OUT_OF_VIEW, isScrollActive] = useArr$([
    `containerPosition${id}`,
    "isScrollActive",
  ]);
  const itemKey = peek$(ctx, `containerItemKey${id}`);
  const lastKey = useRef(itemKey);
  // A recycled cell jumps to its new item's place: only a moved item slides.
  const reused =
    itemKey !== undefined &&
    lastKey.current !== undefined &&
    lastKey.current !== itemKey;
  if (itemKey !== undefined) lastKey.current = itemKey;
  // Only a change of data moves items; a header or row resizing shifts them.
  const data = ctx.state.props.data;
  const lastData = useRef(data);
  const dataChanged = lastData.current !== data;
  lastData.current = data;
  const skip =
    !dataChanged || reused || isScrollActive || ctx.state.scrollingTo;

  return (
    <Reanimated.View
      ref={refView}
      layout={skip ? undefined : layout}
      style={[
        style,
        { contain: "paint layout style" } as ViewStyle,
        horizontal ? { left: position as number } : { top: position as number },
      ]}
    >
      {children}
    </Reanimated.View>
  );
}

/**
 * The package pins a header only at the scroller's edge; in a track ending at
 * the next header, the browser pins it at `offset` and the next pushes it out.
 */
function StickyPositionView({
  id,
  style,
  refView,
  stickyHeaderConfig,
  children,
}: StickyPositionViewProps) {
  // `positions` mutates in place: the Compiler would keep the first `next`.
  "use no memo";
  const ctx = useStateContext();
  const { state } = ctx;
  const [position = POSITION_OUT_OF_VIEW, itemIndex] = useArr$([
    `containerPosition${id}`,
    `containerItemIndex${id}`,
    "totalSize",
    // Each one re-sorts the cells, which puts the track last again.
    "containerLayoutEpoch",
  ]) as [number | undefined, number];
  const sticky = state.props.stickyHeaderIndicesArr;
  const next = state.positions[sticky[sticky.indexOf(itemIndex) + 1]];
  const track = useStuck();

  // After the package's sort, which runs in a parent's layout effect.
  useLayoutEffect(() => {
    queueMicrotask(() =>
      keepInOrder(ctx, track.current as unknown as HTMLElement, itemIndex),
    );
  });

  return (
    <View
      ref={track}
      pointerEvents="box-none"
      style={[
        style,
        {
          bottom: next === undefined ? 0 : undefined,
          height: next === undefined ? undefined : next - position,
          top: position,
          zIndex: itemIndex + 1000,
        },
      ]}
    >
      <View
        ref={refView}
        style={
          {
            position: "sticky",
            top: stickyHeaderConfig?.offset ?? 0,
          } as unknown as ViewStyle
        }
      >
        {children}
      </View>
    </View>
  );
}

/**
 * Moves the track before the next item's cell, so Tab follows the list: the
 * package sorts cells by `refView`, here the pin inside, so the track sorts last.
 */
function keepInOrder(
  ctx: ReturnType<typeof useStateContext>,
  cell: HTMLElement | null,
  index: number,
) {
  const parent = cell?.parentElement as MovableParent | null | undefined;
  if (!cell || !parent) return;
  let before: Element | null = null;
  let nearest = Number.POSITIVE_INFINITY;
  for (const [containerId, ref] of ctx.viewRefs) {
    const at = peek$(ctx, `containerItemIndex${containerId}`) as
      | number
      | undefined;
    const element = ref.current as HTMLElement | null;
    if (at === undefined || at <= index || at >= nearest || !element) continue;
    // Another sticky cell registers its pin too.
    const sibling: HTMLElement | null =
      element.parentElement === parent ? element : element.parentElement;
    if (sibling?.parentElement !== parent) continue;
    nearest = at;
    before = sibling;
  }
  if (!before || cell.nextElementSibling === before) return;
  const focused = cell.ownerDocument.activeElement as HTMLElement | null;
  if (parent.moveBefore && parent.isConnected) parent.moveBefore(cell, before);
  else parent.insertBefore(cell, before);
  // `insertBefore` drops focus from what it moves; the package restores it too.
  if (focused?.isConnected && focused !== cell.ownerDocument.activeElement)
    focused.focus({ preventScroll: true });
}

/** Chrome 133+; not in TypeScript's DOM types yet. */
type MovableParent = HTMLElement & {
  moveBefore?: (node: Node, child: Node | null) => void;
};
