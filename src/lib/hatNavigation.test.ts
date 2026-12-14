import { afterEach, describe, expect, it, vi } from "vitest";
import { beginHatHistory, canGoBackInHat, isStaleHatEntry, resetHatHistory, stampHatEntry } from "./hatNavigation";

function browserHistory(navigationType?: PerformanceNavigationTiming["type"]) {
  const storage = new Map<string, string>();
  type Entry = { idx: number; key: string };
  const history = {
    state: { idx: 0, key: "initial" },
    replaceState(state: Entry) { history.state = state; },
  };
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, value: string) => storage.set(k, value),
  });
  vi.stubGlobal("window", { history, performance: { getEntriesByType: () => [{ type: navigationType }] } });
  return history;
}

afterEach(() => vi.unstubAllGlobals());

describe("hat history", () => {
  it("does not judge a new entry while the router still renders the page before it", () => {
    const history = browserHistory("navigate");
    stampHatEntry("initial");
    // A tap that shows a message and navigates: the push is in window.history, the message renders first.
    history.state = { idx: 1, key: "sign-in" };
    expect(isStaleHatEntry(true, "initial")).toBe(false);
    expect(isStaleHatEntry(true, "sign-in")).toBe(true);
  });

  it("rejects a previous hat on Back and an earlier visit to the same hat on Forward", () => {
    const history = browserHistory();
    stampHatEntry("initial");
    const personalEntry = history.state;
    history.state = { idx: 1, key: "personal-child" };
    stampHatEntry("personal-child");
    beginHatHistory();
    history.state = { idx: 1, key: "business" };
    stampHatEntry("business");
    const businessEntry = history.state;
    expect(canGoBackInHat()).toBe(false);
    history.state = personalEntry;
    expect(isStaleHatEntry(true)).toBe(true);

    history.state = businessEntry;
    beginHatHistory();
    history.state = { idx: 1, key: "personal-again" };
    stampHatEntry("personal-again");
    history.state = businessEntry;
    expect(isStaleHatEntry(true)).toBe(true);
  });

  it("keeps same-hat history across reload and invalidates it on logout", () => {
    const history = browserHistory();
    stampHatEntry("initial");
    const root = history.state;
    history.state = { idx: 1, key: "child" };
    stampHatEntry("child");
    expect(isStaleHatEntry(true)).toBe(false);
    expect(canGoBackInHat()).toBe(true);
    resetHatHistory();
    history.state = root;
    expect(isStaleHatEntry(true)).toBe(true);
  });

  it("rejects an untagged Back entry from another document even when the router index matches", () => {
    const history = browserHistory("back_forward");
    beginHatHistory();
    expect(isStaleHatEntry(true)).toBe(true);
    expect(isStaleHatEntry(false)).toBe(false);
    stampHatEntry(history.state.key);
    expect(isStaleHatEntry(true)).toBe(false);
  });

  it("restores within-hat Back after recovery to an earlier history index", () => {
    const history = browserHistory();
    history.state = { idx: 5, key: "old-root" };
    beginHatHistory();
    stampHatEntry("old-root");
    history.state = { idx: 2, key: "recovered-root" };
    stampHatEntry("recovered-root");
    expect(canGoBackInHat()).toBe(false);
    history.state = { idx: 3, key: "new-child" };
    stampHatEntry("new-child");
    expect(canGoBackInHat()).toBe(true);
  });
});
