/** Strip non-digits; empty → null. */
export function digitsOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = String(value).replace(/\D/g, "");
  return d === "" ? null : d;
}

/** Trim and truncate; empty → null. */
export function trunc(
  value: string | null | undefined,
  max: number,
): string | null {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max) : s;
}

/** Escape `\`, `%`, `_` for use inside SQL LIKE/ILIKE patterns. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
