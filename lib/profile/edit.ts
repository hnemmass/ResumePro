/** Changes to one list in a profile. Each returns a new list. */

type Item = { id: string };

export function addItem<T extends Item>(list: readonly T[], item: T): T[] {
  return [...list, item];
}

export function updateItem<T extends Item>(
  list: readonly T[],
  id: string,
  changes: Partial<Omit<T, "id">>,
): T[] {
  return list.map((item) => (item.id === id ? { ...item, ...changes } : item));
}

export function removeItem<T extends Item>(list: readonly T[], id: string): T[] {
  return list.filter((item) => item.id !== id);
}

/** Swaps an entry with its neighbour; a move past either end changes nothing. */
export function moveItem<T extends Item>(
  list: readonly T[],
  id: string,
  step: -1 | 1,
): T[] {
  const from = list.findIndex((item) => item.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return [...list];

  return list.map((item, index) => {
    if (index === from) return list[to];
    return index === to ? list[from] : item;
  });
}
