import { describe, expect, it } from "vitest";
import { timeAgo } from "./timeAgo";

const now = Date.parse("2026-12-18T12:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("timeAgo", () => {
  it("picks minutes, hours and days", () => {
    expect(timeAgo(ago(5 * 60_000), "en", now)).toBe("5 minutes ago");
    expect(timeAgo(ago(2 * 3_600_000), "en", now)).toBe("2 hours ago");
    expect(timeAgo(ago(3 * 86_400_000), "en", now)).toBe("3 days ago");
  });

  it("rounds the first minute and a half to one minute", () => {
    expect(timeAgo(ago(1000), "en", now)).toBe("1 minute ago");
  });
});
