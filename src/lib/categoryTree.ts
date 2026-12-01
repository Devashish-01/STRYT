import type { Category } from "@/types";

/** Depth-first search for a category by id. Two copies of this walk existed — one exported from
 *  CategoryStrip, one private to CategoryListing — and they behaved identically. */
export function findCategoryNode(tree: Category[], id: string): Category | undefined {
  for (const c of tree) {
    if (c.id === id) return c;
    const found = findCategoryNode(c.children ?? [], id);
    if (found) return found;
  }
  return undefined;
}

/** Collect every descendant category id under a node so parent filters match leaf listings. */
export function descendantCategoryIds(node?: { id: string; children?: { id: string; children?: unknown }[] }): string[] {
  return (node?.children ?? []).flatMap((c) => [c.id, ...descendantCategoryIds(c as Category)]);
}

/** Return [selectedId, ...allDescendantIds] for a category node lookup. */
export function categoryMatchIds(tree: Category[], id: string | null | undefined): string[] | undefined {
  if (!id) return undefined;
  const node = findCategoryNode(tree, id);
  return node ? [node.id, ...descendantCategoryIds(node)] : [id];
}
