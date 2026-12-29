export function fmtInt(n: number | string | null | undefined): string {
  const v = typeof n === "number" ? n : Number(String(n ?? "").replace(/\D/g, ""));
  if (!Number.isFinite(v)) return "";
  return v.toLocaleString("pt-BR");
}

export function fmtMoney(v: string | number | null | undefined): string {
  if (v == null || v === "") return "";
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return String(v);
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function fmtDateBr(iso: string | null | undefined): string {
  if (!iso) return "";
  const s = String(iso).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return s;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function fmtDateTimeBr(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function tipoLabel(tipocad: "F" | "J"): string {
  return tipocad === "J" ? "Jurídica" : "Física";
}

export function digitsOfNumero(numero: number): string[] {
  return String(Math.max(0, Math.trunc(numero))).split("");
}
