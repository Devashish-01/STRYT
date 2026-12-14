import { describe, expect, it } from "vitest";
import { normalizeAlert } from "./useNotificationBadges";

describe("notification alert normalization and follow-request dedup keys (ISSUE-005)", () => {
  it("gives simultaneous follow requests from different users distinct dedup keys even with identical text", () => {
    const first = normalizeAlert({
      id: "notif-1",
      type: "SYSTEM",
      title: "New follow request",
      body: "Rahul wants to follow you.",
      deep_link: "/followers",
      metadata: { followRequesterId: "user-rahul-1" },
    });
    const second = normalizeAlert({
      id: "notif-2",
      type: "SYSTEM",
      title: "New follow request",
      body: "Rahul wants to follow you.",
      deep_link: "/followers",
      metadata: { followRequesterId: "user-rahul-2" },
    });
    expect(first?.dedupKey).toBe("requester:user-rahul-1");
    expect(second?.dedupKey).toBe("requester:user-rahul-2");
    expect(first?.dedupKey).not.toBe(second?.dedupKey);
  });

  it("aligns realtime row and FCM push dedupKey for the same requester", () => {
    const realtime = normalizeAlert({
      id: "notif-1",
      type: "SYSTEM",
      title: "New follow request",
      body: "Asha wants to follow you.",
      deep_link: "/followers",
      metadata: { followRequesterId: "user-asha" },
    });
    const push = normalizeAlert({
      type: "SYSTEM",
      title: "New follow request",
      body: "Asha wants to follow you.",
      url: "/followers",
      followRequesterId: "user-asha",
    });
    expect(realtime?.dedupKey).toBe("requester:user-asha");
    expect(push?.dedupKey).toBe("requester:user-asha");
  });
});
