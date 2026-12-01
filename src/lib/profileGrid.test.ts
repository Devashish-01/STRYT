import { describe, it, expect } from "vitest";
import {
  buildProfileGridItems,
  buildProfileLiveItems,
  filterProfileGridItems,
  filterProfileMenuGroups,
  mergeUniqueStories,
  profileTabFromParam,
} from "./profileGrid";
import type { Agreement, AppointmentRecord, CommunityPost, MyQueueEntry, Story } from "@/types";

function makeStory(overrides: Partial<Story> = {}): Story {
  return {
    id: "s1",
    authorName: "Dev",
    authorAvatar: "",
    authorType: "user",
    image: "https://example.com/s1.jpg",
    caption: "Street chai",
    postedAt: "1h ago",
    expiresInHrs: 24,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    cta: "",
    viewed: false,
    tapTarget: "",
    ...overrides,
  };
}

function makePost(overrides: Partial<CommunityPost> = {}): CommunityPost {
  return {
    id: "p1",
    type: "RECOMMENDATION",
    authorName: "Dev",
    authorAvatar: "",
    title: "Best dosa nearby?",
    body: "Looking for crisp masala dosa",
    area: "Amanora",
    postedAt: "2h ago",
    likes: 4,
    liked: false,
    commentsCount: 2,
    ...overrides,
  };
}

describe("profileGrid helpers", () => {
  it("resolves URL tab param safely", () => {
    expect(profileTabFromParam("activity")).toBe("activity");
    expect(profileTabFromParam("saved")).toBe("saved");
    expect(profileTabFromParam("badges")).toBe("badges");
    expect(profileTabFromParam("unknown")).toBe("posts");
    expect(profileTabFromParam(null)).toBe("posts");
  });

  it("deduplicates live stories and saved highlights", () => {
    const active = [makeStory({ id: "s1" }), makeStory({ id: "s2" })];
    const highlights = [makeStory({ id: "s2", isHighlighted: true }), makeStory({ id: "s3", isHighlighted: true })];
    expect(mergeUniqueStories(active, highlights).map((s) => s.id)).toEqual(["s2", "s1", "s3"]);
  });

  it("classifies stories, photo posts, and text-only posts accurately", () => {
    const now = 1_700_000_000_000;
    const active = [makeStory({ id: "s-live", expiresAt: new Date(now + 60_000).toISOString() })];
    const highlights = [makeStory({ id: "s-hl", isHighlighted: true, expiresAt: new Date(now - 60_000).toISOString() })];
    const posts = [
      makePost({ id: "p-photo", media: ["https://example.com/1.jpg", "https://example.com/2.jpg"], showOnProfile: true }),
      makePost({ id: "p-text", showOnProfile: false }),
    ];

    const { items } = buildProfileGridItems(posts, active, highlights, now);
    expect(items.map((x) => [x.kind, x.id])).toEqual([
      ["story", "story:s-live"],
      ["story", "story:s-hl"],
      ["photo-post", "post:p-photo"],
      ["text-post", "post:p-text"],
    ]);

    expect(filterProfileGridItems(items, "visual").map((x) => x.id)).toEqual([
      "story:s-live",
      "story:s-hl",
      "post:p-photo",
    ]);
    expect(filterProfileGridItems(items, "posts").map((x) => x.id)).toEqual([
      "post:p-photo",
      "post:p-text",
    ]);
    const textTile = items.find((x) => x.id === "post:p-text");
    expect(textTile && textTile.kind === "text-post" ? textTile.hiddenFromPublic : false).toBe(true);
  });

  it("builds live utility items only for active queues, live orders/bookings, and open agreements", () => {
    const queues: MyQueueEntry[] = [
      { tokenId: "q1", businessId: "b1", businessName: "Cafe", businessImage: "", partySize: "2", position: 1, peopleAhead: 0, estWaitMin: 5, status: "CALLED", joinedAtISO: "" },
      { tokenId: "q2", businessId: "b2", businessName: "Done", businessImage: "", partySize: "1", position: 4, peopleAhead: 3, estWaitMin: 0, status: "SERVED", joinedAtISO: "" },
    ];
    const appointments: AppointmentRecord[] = [
      {
        id: "a1", targetType: "BUSINESS", targetId: "b1", targetName: "Kirana",
        customerId: "u1", customerName: "Dev", packageName: "Milk x2", packagePrice: 120,
        dateLabel: "Today", timeLabel: "ASAP", scheduledForISO: "", status: "PENDING", createdAtISO: "",
        fulfillmentType: "DELIVERY",
      },
      {
        id: "a2", targetType: "BUSINESS", targetId: "b2", targetName: "Past",
        customerId: "u1", customerName: "Dev", packageName: "Old", packagePrice: 50,
        dateLabel: "Yesterday", timeLabel: "10:00", scheduledForISO: "", status: "COMPLETED", createdAtISO: "",
      },
    ];
    const agreements: Agreement[] = [
      {
        id: "ag1", requestId: "r1", requestTitle: "Fix tap", proposalId: "pr1", requesterUserId: "u1", requesterName: "Dev",
        requesterAvatar: "", responderUserId: "u2", responderName: "Ramesh", responderAvatar: "", agreedPrice: 400,
        terms: "", scheduledFor: "", requesterConfirmed: true, responderConfirmed: true, paymentMode: "OFFLINE",
        status: "IN_PROGRESS", createdAt: "",
      },
      {
        id: "ag2", requestId: "r2", requestTitle: "Closed deal", proposalId: "pr2", requesterUserId: "u1", requesterName: "Dev",
        requesterAvatar: "", responderUserId: "u2", responderName: "Suresh", responderAvatar: "", agreedPrice: 200,
        terms: "", scheduledFor: "", requesterConfirmed: true, responderConfirmed: true, paymentMode: "OFFLINE",
        status: "COMPLETED", createdAt: "",
      },
    ];

    const live = buildProfileLiveItems({ queues, appointments, agreements, currentUserId: "u1" });
    expect(live.map((x) => x.id)).toEqual(["q:q1", "a:a1", "ag:ag1"]);
    expect(live[0].chip).toBe("Your turn");
    expect(live[1].chipTone).toBe("delivery");
    expect(live[2].sub).toBe("with Ramesh");
  });

  it("filters menu directory groups by multi-term keywords", () => {
    const groups = [
      {
        id: "activity",
        title: "Your activity",
        rows: [
          { id: "saved", label: "Saved", keywords: "bookmarks shops", onClick: () => {} },
          { id: "queues", label: "Queues", keywords: "tokens wait", onClick: () => {} },
        ],
      },
      {
        id: "settings",
        title: "Settings & privacy",
        rows: [
          { id: "privacy", label: "Privacy", keywords: "public name hide", onClick: () => {} },
        ],
      },
    ];

    expect(filterProfileMenuGroups(groups, "").length).toBe(2);
    expect(filterProfileMenuGroups(groups, "bookmarks shops").map((g) => g.rows.map((r) => r.id))).toEqual([
      ["saved"],
    ]);
    expect(filterProfileMenuGroups(groups, "privacy").map((g) => g.id)).toEqual(["settings"]);
  });
});
