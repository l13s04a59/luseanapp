/** Brazilian date helpers: UI dd/mm/aaaa ↔ persist YYYY-MM-DD. */

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** True when YYYY-MM-DD is a real calendar date (UTC). */
export function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  const dt = new Date(`${iso}T00:00:00Z`);
  return (
    !Number.isNaN(dt.getTime()) &&
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

/** Mask typed digits as dd/mm/aaaa (max 8 digits). */
export function maskBrDate(raw: string): string {
  const digits = String(raw ?? "")
    .replace(/\D/g, "")
    .slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** YYYY-MM-DD → dd/mm/aaaa; empty/invalid → "". */
export function isoToBrDate(value: string | null | undefined): string {
  if (!value) return "";
  const iso = String(value).trim().slice(0, 10);
  if (!isValidIsoDate(iso)) return "";
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** dd/mm/aaaa → YYYY-MM-DD, or null if empty/incomplete/invalid. */
export function brDateToIso(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (!m) return null;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  const iso = `${yyyy}-${pad2(mm)}-${pad2(dd)}`;
  return isValidIsoDate(iso) ? iso : null;
}

/**
 * Accept ISO (YYYY-MM-DD) or BR (dd/mm/aaaa). Empty → null.
 * Throws when non-empty but not a valid calendar date.
 */
export function parseFlexibleDate(
  value: unknown,
  label = "Data",
): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    if (!isValidIsoDate(s)) {
      throw new Error(`${label} inválida.`);
    }
    return s;
  }
  const iso = brDateToIso(s);
  if (!iso) {
    throw new Error(`${label} inválida (use dd/mm/aaaa).`);
  }
  return iso;
}
