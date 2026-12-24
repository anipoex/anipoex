import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { client } from "@/graphql/client";
import { UserTitleLanguage } from "@/graphql/types.generated";
import { desktop } from "@/utils/desktop";
import type { User } from "../../types/user";
import { parseFragment } from "../../utils/parse-fragment";
import { CLIENT_ID, REDIRECT_URI } from "./constants";
import { ViewerDocument } from "./graphql/viewer.generated";

const AUTHORIZE_URL = process.env.EXPO_PUBLIC_ANILIST_AUTHORIZE_URL;

/** The token is a one-year credential with no scopes */
export const anilist = {
  /** Null when the user cancels: not an error. */
  async authorize(): Promise<{ accessToken: string } | null> {
    if (!AUTHORIZE_URL) {
      throw new Error(
        "Missing AniList authorize URL — set EXPO_PUBLIC_ANILIST_AUTHORIZE_URL",
      );
    }

    if (!CLIENT_ID) {
      throw new Error(
        `Missing AniList client ID — set EXPO_PUBLIC_ANILIST_CLIENT_ID_${Platform.select({ web: "WEB", default: "NATIVE" })}`,
      );
    }

    // Implicit grant takes only these two params. The redirect URI comes from
    // the AniList app registration, not from the query string.
    const url = `${AUTHORIZE_URL}?client_id=${encodeURIComponent(CLIENT_ID)}&response_type=token`;
    // Desktop signs in in its own window, stopping before the redirect loads.
    const redirect = desktop
      ? await desktop.signIn(url)
      : await WebBrowser.openAuthSessionAsync(url, REDIRECT_URI).then(
          (result) => (result.type === "success" ? result.url : null),
        );

    // A denied grant comes back with `error=`: same as closing the window.
    if (!redirect || /[?#&]error=/.test(redirect)) return null;

    const accessToken = parseFragment(redirect).access_token;
    if (!accessToken) {
      throw new Error("AniList did not return an access_token");
    }
    return { accessToken };
  },

  async fetchViewer(): Promise<User> {
    // `silent`: sign-in reports this failure itself, with its own copy.
    const { data } = await client.query({
      query: ViewerDocument,
      fetchPolicy: "network-only",
      context: { silent: true },
    });

    const viewer = data?.Viewer;
    if (!viewer) {
      throw new Error("AniList did not return Viewer");
    }

    return {
      id: viewer.id,
      name: viewer.name,
      avatarUrl: viewer.avatar?.large ?? null,
      scoreFormat: viewer.mediaListOptions?.scoreFormat ?? null,
      titleLanguage: viewer.options?.titleLanguage ?? UserTitleLanguage.Romaji,
    };
  },
};
