// Names for the Phantoms that fill empty seats in solo mode (pure).
// A Phantom gets a free name from PHANTOM_NAME_LIST, picked with the random
// value passed in. When the list runs out, "Phantom N" with the lowest free N.
// Names compare case-insensitively.

export const PHANTOM_NAME_LIST: readonly string[] = [
  "Beatrice",
  "Cornelius",
  "Dorothea",
  "Ezra",
  "Florence",
  "Gideon",
  "Harriet",
  "Ignatius",
  "Josephine",
  "Lavinia",
  "Mortimer",
  "Ophelia",
  "Percival",
  "Rosalind",
  "Thaddeus",
  "Winifred",
];

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function phantomNamer(
  list: readonly { name: string }[],
  count: number,
  randoms: readonly number[],
): string[] {
  const used = new Set<string>(list.map((p) => p.name.toLowerCase()));
  const result: string[] = [];
  let n = 1;
  for (let j = 0; j < count; j += 1) {
    const free = PHANTOM_NAME_LIST.filter((name) => !used.has(name.toLowerCase()));
    let name: string;
    if (free.length > 0) {
      const r = clamp01(randoms[j] ?? 0);
      name = free[Math.min(free.length - 1, Math.floor(r * free.length))] as string;
    } else {
      while (used.has(`phantom ${n}`)) n += 1;
      name = `Phantom ${n}`;
    }
    used.add(name.toLowerCase());
    result.push(name);
  }
  return result;
}
