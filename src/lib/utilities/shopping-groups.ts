interface Grouped {
  categoryId: string;
  categoryName: string;
}

/** Keeps the order the items came in, which is the order of the household's categories. */
export function groupByCategory<T extends Grouped>(items: T[]): { id: string; name: string; items: T[] }[] {
  const groups = new Map<string, { id: string; name: string; items: T[] }>();
  for (const item of items) {
    const group = groups.get(item.categoryId);
    if (group) group.items.push(item);
    else groups.set(item.categoryId, { id: item.categoryId, name: item.categoryName, items: [item] });
  }
  return [...groups.values()];
}
