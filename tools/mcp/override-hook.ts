// Node module hook for simulation child processes only. Node loads this file on
// its hooks thread. It rewrites the `export const` lines of
// games/ghost-run/constants.ts in memory, so the file on disk never changes.
// Every other URL passes through unchanged.

type Overrides = Readonly<Record<string, number>>;
type LoadResult = { format?: string | null; source?: unknown; shortCircuit?: boolean };
type NextLoad = (url: string, context: object) => Promise<LoadResult>;

const CONSTANTS_URL = new URL("../../games/ghost-run/constants.ts", import.meta.url).href;
const NAME = /^[A-Z][A-Z0-9_]*$/;

let overrides: Overrides = {};

// Called once on the hooks thread with the `data` given to register().
export function initialize(data: unknown): void {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error("Override data must be an object");
  }
  overrides = data as Overrides;
}

export async function load(url: string, context: object, nextLoad: NextLoad): Promise<LoadResult> {
  const loaded = await nextLoad(url, context);
  if (url !== CONSTANTS_URL || Object.keys(overrides).length === 0) return loaded;
  if (loaded.source === undefined || loaded.source === null) {
    throw new Error("constants.ts loaded without source");
  }
  const text =
    typeof loaded.source === "string"
      ? loaded.source
      : new TextDecoder().decode(loaded.source as ArrayBufferView | ArrayBuffer);
  return { ...loaded, source: rewriteConstants(text, overrides) };
}

// Pure. Replaces the value of each `export const NAME = value;` line in `text`.
// Throws if a name is not an identifier, a value is not a finite number, or a
// name has no matching `export const` line.
export function rewriteConstants(text: string, values: Overrides): string {
  let out = text;
  for (const [name, value] of Object.entries(values)) {
    if (!NAME.test(name)) {
      throw new Error(`Override name ${JSON.stringify(name)} is not an identifier`);
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`Override ${name} must be a finite number`);
    }
    const line = new RegExp(`^(export const ${name} = )[^;\\n]*;`, "m");
    if (!line.test(out)) {
      throw new Error(`Override ${name} is not an export const in constants.ts`);
    }
    out = out.replace(line, (_match, head: string) => `${head}${String(value)};`);
  }
  return out;
}
