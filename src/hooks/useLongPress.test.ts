import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

const setPressingSpy = vi.fn();

vi.mock("react", async (orig) => {
  const mod = await orig<typeof import("react")>();
  return {
    ...mod,
    useState: <T,>(init: T) => [init, setPressingSpy] as const,
  };
});

import { useLongPress } from "./useLongPress";

function captureHook(onLongPress: () => void, delay = 450) {
  let api!: ReturnType<typeof useLongPress>;
  function Harness() {
    api = useLongPress(onLongPress, delay);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  return api;
}

describe("useLongPress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setPressingSpy.mockClear();
    (globalThis as any).window = {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as any).window;
  });

  it("triggers onLongPress after 450ms and swallows the trailing tap", () => {
    const onLong = vi.fn();
    const onTap = vi.fn();
    const api = captureHook(onLong, 450);

    api.handlers.onTouchStart({ touches: [{ clientX: 50, clientY: 50 }] } as any);
    expect(setPressingSpy).toHaveBeenCalledWith(true);

    vi.advanceTimersByTime(449);
    expect(onLong).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onLong).toHaveBeenCalledTimes(1);

    const wrappedTap = api.wrapTap(onTap);
    wrappedTap();
    expect(onTap).not.toHaveBeenCalled();
    wrappedTap();
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it("cancels hold when touch drags beyond threshold or cancels", () => {
    const onLong = vi.fn();
    const api = captureHook(onLong, 450);

    api.handlers.onTouchStart({ touches: [{ clientX: 10, clientY: 10 }] } as any);
    api.handlers.onTouchMove({ touches: [{ clientX: 25, clientY: 10 }] } as any);
    vi.advanceTimersByTime(500);
    expect(onLong).not.toHaveBeenCalled();

    api.handlers.onTouchStart({ touches: [{ clientX: 10, clientY: 10 }] } as any);
    api.handlers.onTouchCancel();
    vi.advanceTimersByTime(500);
    expect(onLong).not.toHaveBeenCalled();
  });

  it("triggers onContextMenu immediately without waiting for timer", () => {
    const onLong = vi.fn();
    const api = captureHook(onLong, 450);
    const preventDefault = vi.fn();

    api.handlers.onContextMenu({ preventDefault } as any);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onLong).toHaveBeenCalledTimes(1);
  });
});
