import * as WebBrowser from "expo-web-browser";

// Web OAuth landing: hands the URL back to the opener and closes the popup.
// No-op on native, where `+native-intent.tsx` rewrites `scheme://auth`.
WebBrowser.maybeCompleteAuthSession();

export default function AuthCallbackScreen() {
  return null;
}
