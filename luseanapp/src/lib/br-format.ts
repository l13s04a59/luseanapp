import { digitsOnly } from "./text";

/** Mask digits as Brazilian CEP 00000-000 (max 8 digits). */
export function formatCep(value: string | null | undefined): string {
  const d = digitsOnly(value);
  if (!d) return "";
  const clipped = d.slice(0, 8);
  if (clipped.length <= 5) return clipped;
  return `${clipped.slice(0, 5)}-${clipped.slice(5)}`;
}

/** Mask digits as CPF 000.000.000-00 while typing (max 11). */
export function formatCpf(value: string | null | undefined): string {
  const d = digitsOnly(value);
  if (!d) return "";
  const clipped = d.slice(0, 11);
  if (clipped.length <= 3) return clipped;
  if (clipped.length <= 6) {
    return `${clipped.slice(0, 3)}.${clipped.slice(3)}`;
  }
  if (clipped.length <= 9) {
    return `${clipped.slice(0, 3)}.${clipped.slice(3, 6)}.${clipped.slice(6)}`;
  }
  return `${clipped.slice(0, 3)}.${clipped.slice(3, 6)}.${clipped.slice(6, 9)}-${clipped.slice(9)}`;
}

/** Mask digits as CNPJ 00.000.000/0000-00 while typing (max 14). */
export function formatCnpj(value: string | null | undefined): string {
  const d = digitsOnly(value);
  if (!d) return "";
  const clipped = d.slice(0, 14);
  if (clipped.length <= 2) return clipped;
  if (clipped.length <= 5) {
    return `${clipped.slice(0, 2)}.${clipped.slice(2)}`;
  }
  if (clipped.length <= 8) {
    return `${clipped.slice(0, 2)}.${clipped.slice(2, 5)}.${clipped.slice(5)}`;
  }
  if (clipped.length <= 12) {
    return `${clipped.slice(0, 2)}.${clipped.slice(2, 5)}.${clipped.slice(5, 8)}/${clipped.slice(8)}`;
  }
  return `${clipped.slice(0, 2)}.${clipped.slice(2, 5)}.${clipped.slice(5, 8)}/${clipped.slice(8, 12)}-${clipped.slice(12)}`;
}
