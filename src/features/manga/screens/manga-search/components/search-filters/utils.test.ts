import { describe, expect, mock, test } from "bun:test";
import type { SearchParams } from "@/features/manga/utils/search-params";
import { closeFilters, filtersDraft$, openFilters } from "./utils";

describe("the filters sheet", () => {
  test("applies the draft once on close, leaving the params untouched", () => {
    const params: SearchParams = { recommended: true, years: { min: 2010 } };
    const onChange = mock();
    openFilters(params);
    filtersDraft$.country.set("KR");
    filtersDraft$.years.min.set(2015);
    expect(params).toEqual({ recommended: true, years: { min: 2010 } });
    closeFilters(params, onChange);
    closeFilters(params, onChange);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      recommended: true,
      country: "KR",
      years: { min: 2015 },
    });
  });

  test("closing without a change applies nothing", () => {
    const onChange = mock();
    openFilters({ sort: "score" });
    closeFilters({ sort: "score" }, onChange);
    expect(onChange).not.toHaveBeenCalled();
  });
});
