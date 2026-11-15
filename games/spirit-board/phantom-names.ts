// Names for the Phantoms that fill empty seats in solo mode.
// Each name is "Phantom N" with the lowest N >= 1 that no Player (or earlier
// result) already uses. Names compare case-insensitively.

export function phantomNames(list: readonly { name: string }[], count: number): string[] {
  const used = new Set<string>(list.map((p) => p.name.toLowerCase()));
  const result: string[] = [];
  let n = 1;
  while (result.length < count) {
    const name = `Phantom ${n}`;
    n += 1;
    if (used.has(name.toLowerCase())) continue;
    used.add(name.toLowerCase());
    result.push(name);
  }
  return result;
}
