export type PublicUrlResult =
  | { ok: true; base: string | null }
  | { ok: false; error: string };

// Checks the PUBLIC_URL env value (Requirements 1.5, 1.12).
// Unset or empty means "not set": base is null and the screen uses its own origin.
// A set value must be an absolute http or https URL; its trailing slashes are removed.
export function parsePublicUrl(raw: string | undefined): PublicUrlResult {
  if (raw === undefined || raw === "") return { ok: true, base: null };
  const error = `PUBLIC_URL must be an absolute http or https URL, got: ${raw}`;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, error };
  return { ok: true, base: raw.replace(/\/+$/, "") };
}
