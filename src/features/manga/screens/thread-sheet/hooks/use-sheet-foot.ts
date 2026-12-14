import { type NativeStackNavigationProp, useNavigation } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Dimensions, Keyboard, type View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * How far the sheet's content runs below the screen or keyboard, to pad it by.
 * Android lays a formSheet out at full height and doesn't lift it at full.
 */
export function useSheetFoot() {
  const navigation =
    useNavigation<
      NativeStackNavigationProp<Record<string, object | undefined>>
    >();
  const { bottom: inset } = useSafeAreaInsets();
  const sheet = useRef<View>(null);
  const keyboardTop = useRef<number | undefined>(undefined);
  const insetNow = useRef(inset);
  const [hidden, setHidden] = useState(0);
  const [measure] = useState(
    () => () =>
      sheet.current?.measureInWindow((_x, y, _width, height) => {
        // Over the keyboard, the field's navigation bar padding goes under it.
        const bottom =
          keyboardTop.current === undefined
            ? Dimensions.get("window").height
            : keyboardTop.current + insetNow.current;
        setHidden(Math.max(0, Math.round(y + height - bottom)));
      }),
  );

  useEffect(() => {
    insetNow.current = inset;
  });

  useEffect(() => {
    // The sheet's react-native-screens footer crashed as the keyboard opened.
    const offAppear = navigation.addListener("transitionEnd", measure);
    const offDetent = navigation.addListener("sheetDetentChange", (e) => {
      if (e.data.stable) measure();
    });
    const shown = Keyboard.addListener("keyboardDidShow", (e) => {
      keyboardTop.current = e.endCoordinates.screenY;
      measure();
    });
    const gone = Keyboard.addListener("keyboardDidHide", () => {
      keyboardTop.current = undefined;
      measure();
    });
    const resized = Dimensions.addEventListener("change", measure);
    return () => {
      offAppear();
      offDetent();
      shown.remove();
      gone.remove();
      resized.remove();
    };
  }, [navigation, measure]);

  return { hidden, sheet, measure };
}
