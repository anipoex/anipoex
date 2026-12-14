import { Button as NativeButton } from "panelui-native/components/button";
import { Typography } from "panelui-native/components/typography";
import { Button as WebButton } from "panelui-web/button";
import { Platform, View } from "react-native";
import { useThemeM3Colors } from "@/hooks/use-theme";

export interface PageFailedProps {
  index: number;
  /** The page's width over height, or the placeholder's. */
  ratio: number;
  /** Retrying: the button spins and takes no press. */
  busy: boolean;
  onRetry: () => void;
}

/** A page that couldn't load, in its place, with a retry. */
export function PageFailed({ index, ratio, busy, onRetry }: PageFailedProps) {
  const m3 = useThemeM3Colors();

  return (
    <View
      className="bg-muted w-full items-center justify-center gap-3"
      style={{
        aspectRatio: ratio,
        backgroundColor: m3?.surfaceContainerHighest,
      }}
    >
      <Typography
        type="small"
        // M3's pair for that box: the app's muted color fell short of 4.5:1
        muted={!m3}
        style={m3 ? { color: m3.onSurfaceVariant } : undefined}
      >
        {busy
          ? `Loading page ${index + 1}…`
          : `Couldn't load page ${index + 1}`}
      </Typography>
      {Platform.OS === "web" ? (
        <WebButton
          variant="secondary"
          size="sm"
          // While busy panelui-web hides the label, which left the button unnamed
          aria-label="Retry"
          loading={busy}
          onClick={onRetry}
        >
          Retry
        </WebButton>
      ) : (
        <NativeButton
          variant="secondary"
          size="sm"
          // Fits the spinner beside "Retry", so it doesn't widen while busy
          className="min-w-22"
          loading={busy}
          onPress={onRetry}
        >
          Retry
        </NativeButton>
      )}
    </View>
  );
}
