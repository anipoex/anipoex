import { expect, test } from "bun:test";
import {
  anilist,
  TRACKERS,
} from "../../../expo/src/features/trackers/definitions.ts";
import { ANILIST_SITE } from "../auth.js";
import { TRACKER_APIS, trackerAllowed } from "./trackers.js";

test("listsEveryTrackerThatRefusesBrowsers", () => {
  const apis = TRACKERS.filter((t) => t.noBrowser).map((t) => t.api);
  expect([...TRACKER_APIS].sort()).toEqual(apis.sort());
});

test("allowsOnlyThoseApis", () => {
  const api = TRACKER_APIS[0];
  expect(trackerAllowed(`${api}/series/1`, "GET")).toBe(true);
  expect(trackerAllowed(`${api}/series/search`, "POST")).toBe(true);
  expect(trackerAllowed(`${api}/account/login`, "PUT")).toBe(true);
  expect(trackerAllowed(`${api}/series/1/rating`, "DELETE")).toBe(true);
  expect(trackerAllowed(`${api}/series/1`, "PATCH")).toBe(false);
  expect(trackerAllowed(`${api}.example.test/x`, "GET")).toBe(false);
  expect(trackerAllowed("https://example.test/v1/series/1", "GET")).toBe(false);
  expect(trackerAllowed(`${api}/../account/x`, "GET")).toBe(false);
  expect(trackerAllowed(`${api}/series/%2e%2e/%2e%2e/account`, "GET")).toBe(
    false,
  );
});

test("signsInOnAniListsSite", () => {
  expect(ANILIST_SITE).toBe(anilist.site);
});
