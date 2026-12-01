import { describe, expect, it } from "vitest";
import {
  buildProfileImprovements,
  countPublicProfilePosts,
  filterVisiblePublicPosts,
  publicProfileTabFromParam,
} from "./publicProfileHelpers";
import type { Story } from "@/types";

function makeStory(overrides: Partial<Story> = {}): Story {
  return {
    id: "s1",
    authorName: "Dev",
    authorAvatar: "",
    authorType: "user",
    image: "https://example.com/s1.jpg",
    caption: "Street sunset",
    postedAt: "1h ago",
    expiresInHrs: 24,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    cta: "None",
    viewed: false,
    tapTarget: "/u/u1",
    ...overrides,
  };
}

describe("publicProfileHelpers", () => {
  it("resolves URL tab param safely", () => {
    expect(publicProfileTabFromParam("asks")).toBe("asks");
    expect(publicProfileTabFromParam("badges")).toBe("badges");
    expect(publicProfileTabFromParam("posts")).toBe("posts");
    expect(publicProfileTabFromParam("saved")).toBe("posts");
    expect(publicProfileTabFromParam(null)).toBe("posts");
  });

  it("filters hidden posts only for visitors, keeping all posts for self", () => {
    const posts = [
      { id: "p1", showOnProfile: true },
      { id: "p2", showOnProfile: false },
      { id: "p3" },
    ];
    expect(filterVisiblePublicPosts(posts, false).map((p) => p.id)).toEqual(["p1", "p3"]);
    expect(filterVisiblePublicPosts(posts, true).map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
  });

  it("counts visible posts plus deduplicated live stories & highlights", () => {
    const posts = [{ showOnProfile: true }, { showOnProfile: false }];
    const active = [makeStory({ id: "s1" })];
    const highlights = [
      makeStory({ id: "s1", isHighlighted: true }),
      makeStory({ id: "s2", isHighlighted: true }),
    ];

    expect(countPublicProfilePosts(posts, active, highlights, false)).toBe(3);
    expect(countPublicProfilePosts(posts, active, highlights, true)).toBe(4);
  });

  it("identifies missing profile elements for self-improvement nudges", () => {
    expect(
      buildProfileImprovements({
        user: { alias: null, area: "   " },
        visiblePostsCount: 0,
        highlightsCount: 0,
      }).map((i) => i.id)
    ).toEqual(["handle", "area", "highlights", "posts"]);

    expect(
      buildProfileImprovements({
        user: { alias: "dev", area: "Amanora Park" },
        visiblePostsCount: 2,
        highlightsCount: 1,
      })
    ).toEqual([]);
  });
});
