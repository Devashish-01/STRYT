import { describe, expect, it, vi } from "vitest";
import { listenForPageHide } from "./useFlushOnHide";

function page() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  return { win, doc };
}

describe("listenForPageHide", () => {
  it("flushes when the page is hidden or unloaded, and not when it comes back", () => {
    const { win, doc } = page();
    const flush = vi.fn();
    listenForPageHide(flush, win, doc);

    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(flush).toHaveBeenCalledTimes(1);

    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(flush).toHaveBeenCalledTimes(1);

    win.dispatchEvent(new Event("pagehide"));
    expect(flush).toHaveBeenCalledTimes(2);
  });

  it("stops listening once removed", () => {
    const { win, doc } = page();
    const flush = vi.fn();
    listenForPageHide(flush, win, doc)();

    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("pagehide"));
    expect(flush).not.toHaveBeenCalled();
  });
});
