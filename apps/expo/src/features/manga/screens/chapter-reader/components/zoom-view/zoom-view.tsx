import {
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  type GestureResponderEvent,
  Platform,
  type ScrollView,
  type ScrollViewProps,
  View,
} from "react-native";
import {
  GestureDetector,
  ScrollView as GestureScrollView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from "react-native-gesture-handler";
import Animated, {
  type AnimatedRef,
  cancelAnimation,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
  useSharedValue,
  withDecay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import type { LegendListRef } from "@/components/layout/legend-list";
import { useTrackpad } from "./hooks/use-trackpad";
import { scrollList } from "./utils/scroll-list";
import {
  clamp,
  nextScale,
  type PinchAnchor,
  pinchAnchor,
  pinchTo,
  type Zoom,
} from "./utils/zoom";

/** A second tap within this long zooms instead. */
const DOUBLE_TAP_MS = 250;

export interface ZoomViewRef {
  /** Takes a page's press: a second one soon after zooms at its point. */
  press: (event: GestureResponderEvent) => void;
}

export interface ZoomViewProps {
  ref?: Ref<ZoomViewRef>;
  /** The list inside, for how far it scrolls. */
  listRef: RefObject<LegendListRef | null>;
  /** A single tap, told once a second one can't follow. */
  onTap: () => void;
  /** A zoomed drag, which the list never sees as its own. */
  onDragStart: () => void;
  children: (list: {
    /** The list's `refScrollView`, scrolled by the zoom on the UI thread. */
    refScrollView: AnimatedRef<ScrollView>;
    renderScrollComponent:
      | ((props: ScrollViewProps) => ReactElement<ScrollViewProps>)
      | undefined;
    /** Room under the footer so the zoomed list ends at the screen's bottom. */
    bottomSpace: number;
  }) => ReactNode;
}

/**
 * Zooms by transform only, 1x to 3x: nothing is laid out again, so letting go
 * changes nothing on screen.
 */
export function ZoomView({
  ref,
  listRef,
  onTap,
  onDragStart,
  children,
}: ZoomViewProps) {
  const node = useRef<View>(null);
  const scrollRef = useAnimatedRef<ScrollView>();
  const scroll = useScrollOffset(scrollRef);
  // get/set, not `.value`: the Compiler reads a `.value` while rendering.
  const size = useSharedValue({ width: 0, height: 0 });
  const maxScroll = useSharedValue(0);
  const scale = useSharedValue(1);
  const translateX = useSharedValue(0);
  // Where a zoomed drag or its momentum wants the list, and a double tap's zoom.
  const scrollY = useSharedValue(0);
  const tapScale = useSharedValue(1);
  const tapPoint = useSharedValue({ x: 0, y: 0 });
  const dragging = useSharedValue(false);
  const flinging = useSharedValue(false);
  const notTap = useSharedValue(false);
  const anchor = useSharedValue<PinchAnchor>({ scale: 1, x: 0, y: 0 });
  const fingers = useSharedValue(0);
  const trackpadFocal = useRef({ x: 0, y: 0 });
  const tapTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [bottomSpace, setBottomSpace] = useState(0);

  useEffect(() => {
    const state = listRef.current?.getState();
    if (!state) return;
    const update = () => {
      const current = listRef.current?.getState();
      if (current)
        maxScroll.set(
          Math.max(0, current.contentLength - current.scrollLength),
        );
    };
    update();
    const unlisten = (["totalSize", "footerSize"] as const).map((type) =>
      state.listen(type, update),
    );
    return () => {
      for (const off of unlisten) off();
    };
  }, [listRef, maxScroll]);

  const start = (x: number, y: number) => {
    "worklet";
    cancelAnimation(translateX);
    cancelAnimation(scrollY);
    cancelAnimation(tapScale);
    anchor.set(
      pinchAnchor(
        {
          scale: scale.get(),
          translateX: translateX.get(),
          scroll: scroll.get(),
        },
        x,
        y,
      ),
    );
  };
  const apply = (zoom: Zoom) => {
    "worklet";
    scale.set(zoom.scale);
    translateX.set(zoom.translateX);
    scrollList(scrollRef, zoom.scroll);
  };
  const update = (factor: number, x: number, y: number) => {
    "worklet";
    apply(
      pinchTo(anchor.get(), {
        factor,
        focalX: x,
        focalY: y,
        width: size.get().width,
        maxScroll: maxScroll.get(),
      }),
    );
  };
  const spaceAt = (zoom: number) => {
    "worklet";
    return size.get().height * (1 - 1 / zoom);
  };
  // Only the footer space waits for the zoom's end: it moves nothing above it.
  const end = (zoom: number) => {
    "worklet";
    scheduleOnRN(setBottomSpace, spaceAt(zoom));
  };
  const minX = () => {
    "worklet";
    return (1 - scale.get()) * size.get().width;
  };

  useAnimatedReaction(
    () => scrollY.get(),
    (y, previous) => {
      if (previous !== null && y !== previous) scrollList(scrollRef, y);
    },
  );
  useAnimatedReaction(
    () => tapScale.get(),
    (next, previous) => {
      if (previous === null || next === previous) return;
      const { x, y } = tapPoint.get();
      update(next / anchor.get().scale, x, y);
    },
  );

  const zoomTo = (target: number, x: number, y: number) => {
    "worklet";
    start(x, y);
    tapPoint.set({ x, y });
    tapScale.set(scale.get());
    tapScale.set(
      withTiming(target, { duration: 200 }, (finished) => {
        // The last frame isn't in `scale` yet.
        end(finished ? target : scale.get());
      }),
    );
  };

  useImperativeHandle(ref, () => ({
    press: ({ nativeEvent }) => {
      const { pageX, pageY } = nativeEvent;
      // A key's or screen reader's press has no point to zoom at, so it needn't
      // wait for a second one. The browser makes it a click with no `detail`.
      const pointless = "detail" in nativeEvent && nativeEvent.detail === 0;
      if (pageX === undefined || pointless) return onTap();
      // A mouse drag too ends in a click.
      if (notTap.get()) return;
      if (tapTimer.current === undefined) {
        tapTimer.current = setTimeout(() => {
          tapTimer.current = undefined;
          onTap();
        }, DOUBLE_TAP_MS);
        return;
      }
      clearTimeout(tapTimer.current);
      tapTimer.current = undefined;
      const target = nextScale(scale.get());
      // Room to zoom into at the list's end; zooming out gives it back after.
      if (target > 1) setBottomSpace(spaceAt(target));
      node.current?.measure((_x, _y, _width, _height, left, top) =>
        scheduleOnUI(zoomTo, target, pageX - left, pageY - top),
      );
    },
  }));
  useEffect(() => () => clearTimeout(tapTimer.current), []);

  const pinch = usePinchGesture({
    onTouchesDown: (event) => {
      fingers.set(event.numberOfTouches);
      // As in a native list, a touch that stops the momentum isn't a tap.
      notTap.set(flinging.get());
      cancelAnimation(translateX);
      cancelAnimation(scrollY);
    },
    onTouchesUp: (event) => {
      fingers.set(event.numberOfTouches);
    },
    onActivate: (event) => {
      start(event.focalX, event.focalY);
    },
    onUpdate: (event) => {
      // Android sends one more update as a finger lifts, its focal point on
      // the finger left.
      if (fingers.get() < 2) return;
      update(event.scale, event.focalX, event.focalY);
    },
    onDeactivate: () => {
      end(scale.get());
    },
  });

  const pan = usePanGesture({
    // Off at 1x, where the list scrolls itself.
    enabled: bottomSpace > 0,
    minDistance: 5,
    // A second finger is the pinch's.
    maxPointers: 1,
    onActivate: () => {
      cancelAnimation(tapScale);
      dragging.set(true);
      notTap.set(true);
      scrollY.set(scroll.get());
      scheduleOnRN(onDragStart);
    },
    onUpdate: (event) => {
      // iOS keeps the pan going beside a pinch, which moves the list itself.
      if (fingers.get() > 1) {
        dragging.set(false);
        scrollY.set(scroll.get());
        return;
      }
      translateX.set(clamp(translateX.get() + event.changeX, minX(), 0));
      scrollY.set(
        clamp(scrollY.get() - event.changeY / scale.get(), 0, maxScroll.get()),
      );
    },
    onDeactivate: (event) => {
      // Letting go of a pinch leaves the page where it is.
      if (event.canceled || !dragging.get()) return;
      // Momentum is scrolling, which Reduce motion leaves alone.
      const reduceMotion = ReduceMotion.Never;
      flinging.set(true);
      translateX.set(
        withDecay({
          velocity: event.velocityX,
          clamp: [minX(), 0],
          reduceMotion,
        }),
      );
      scrollY.set(
        withDecay(
          {
            velocity: -event.velocityY / scale.get(),
            clamp: [0, maxScroll.get()],
            reduceMotion,
          },
          () => {
            flinging.set(false);
          },
        ),
      );
    },
  });

  // Together, so a finger added to a drag still starts a pinch.
  const gesture = useSimultaneousGestures(pinch, pan);

  // Android cancels a pinch a plain ScrollView claims first; the gesture
  // handler's interruptible one lets it take over. Web's list is plain divs.
  const renderScrollComponent =
    Platform.OS === "web"
      ? undefined
      : (props: ScrollViewProps) => (
          <GestureScrollView
            {...props}
            disallowInterruption={false}
            // On iOS a quick swipe reached the list first, and moved only it.
            requireToFail={pan}
          />
        );

  useTrackpad(node, {
    onPinchStart: (x, y) => {
      trackpadFocal.current = { x, y };
      start(x, y);
    },
    onPinch: (factor) =>
      update(factor, trackpadFocal.current.x, trackpadFocal.current.y),
    onPinchEnd: () => end(scale.get()),
    onScroll: (dx, dy) => {
      if (scale.get() <= 1) return false;
      cancelAnimation(scrollY);
      translateX.set(clamp(translateX.get() - dx, minX(), 0));
      // Unscaled, the list would move zoom times as far as the fingers.
      scrollList(
        scrollRef,
        clamp(scroll.get() + dy / scale.get(), 0, maxScroll.get()),
      );
      return true;
    },
  });

  const zoomStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }, { scale: scale.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={node}
        style={{ flex: 1, overflow: "hidden" }}
        onLayout={({ nativeEvent }) => {
          size.set(nativeEvent.layout);
          // A narrower view (rotation, resize) keeps the zoom on screen.
          translateX.set(
            clamp(
              translateX.get(),
              (1 - scale.get()) * nativeEvent.layout.width,
              0,
            ),
          );
        }}
      >
        <Animated.View
          style={[{ flex: 1, transformOrigin: "left top" }, zoomStyle]}
        >
          {children({
            refScrollView: scrollRef,
            renderScrollComponent,
            bottomSpace,
          })}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
