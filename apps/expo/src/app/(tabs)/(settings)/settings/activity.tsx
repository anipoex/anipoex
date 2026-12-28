import { Redirect, useLocalSearchParams } from "expo-router";

/** Links made before Activity moved to /activity: posted notifications. */
export default function OldActivityScreen() {
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  return (
    <Redirect
      href={{ pathname: "/activity", params: filter ? { filter } : {} }}
    />
  );
}
