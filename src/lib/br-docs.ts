import { digitsOnly } from "./text";

/** Reject trivial repeated-digit documents (000…, 111…). */
function allSameDigits(digits: string): boolean {
  return /^(\d)\1+$/.test(digits);
}

function cpfCheckDigit(base: string, factorStart: number): number {
  let sum = 0;
  for (let i = 0; i < base.length; i++) {
    sum += Number(base[i]) * (factorStart - i);
  }
  const rem = (sum * 10) % 11;
  return rem === 10 ? 0 : rem;
}

/**
 * Official CPF check-digit validation (last 2 digits).
 * Accepts formatted or raw input; requires exactly 11 digits.
 */
export function isValidCpf(value: string | null | undefined): boolean {
  const d = digitsOnly(value);
  if (!d || d.length !== 11) return false;
  if (allSameDigits(d)) return false;
  const d1 = cpfCheckDigit(d.slice(0, 9), 10);
  if (d1 !== Number(d[9])) return false;
  const d2 = cpfCheckDigit(d.slice(0, 10), 11);
  return d2 === Number(d[10]);
}

function cnpjCheckDigit(base: string, weights: number[]): number {
  let sum = 0;
  for (let i = 0; i < base.length; i++) {
    sum += Number(base[i]) * weights[i]!;
  }
  const rem = sum % 11;
  return rem < 2 ? 0 : 11 - rem;
}

const CNPJ_W1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_W2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

/**
 * Official CNPJ check-digit validation (last 2 digits).
 * Accepts formatted or raw input; requires exactly 14 digits.
 */
export function isValidCnpj(value: string | null | undefined): boolean {
  const d = digitsOnly(value);
  if (!d || d.length !== 14) return false;
  if (allSameDigits(d)) return false;
  const d1 = cnpjCheckDigit(d.slice(0, 12), CNPJ_W1);
  if (d1 !== Number(d[12])) return false;
  const d2 = cnpjCheckDigit(d.slice(0, 13), CNPJ_W2);
  return d2 === Number(d[13]);
}

/** Normalize + validate CPF; throws with a clear message when invalid. */
export function requireValidCpf(value: string | null | undefined): string {
  const d = digitsOnly(value);
  if (!d || d.length !== 11) {
    throw new Error("CPF deve ter 11 dígitos.");
  }
  if (!isValidCpf(d)) {
    throw new Error("CPF inválido — dígito verificador não confere.");
  }
  return d;
}

/** Normalize + validate CNPJ; throws with a clear message when invalid. */
export function requireValidCnpj(value: string | null | undefined): string {
  const d = digitsOnly(value);
  if (!d || d.length !== 14) {
    throw new Error("CNPJ deve ter 14 dígitos.");
  }
  if (!isValidCnpj(d)) {
    throw new Error("CNPJ inválido — dígito verificador não confere.");
  }
  return d;
}
