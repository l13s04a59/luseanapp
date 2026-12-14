import type { requirePortalApiSession } from "./portal-api-auth";

export function requireCasarotariaSession(
  auth: Awaited<ReturnType<typeof requirePortalApiSession>>,
  feature = "Este recurso",
) {
  if (!auth.ok) return auth;
  if (auth.schema !== "casarotaria") {
    return {
      ok: false as const,
      status: 403,
      error: `${feature} disponível apenas no ambiente CASA ROTÁRIA.`,
    };
  }
  return auth;
}

export const CARGOS = [
  "Presidente",
  "Vice-Presidente",
  "Presidente Eleito",
  "Ex-Presidente Imediato",
  "Secretário",
  "Tesoureiro",
  "Diretor de Protocolo",
  "Sem Cargo",
] as const;

export type Cargo = (typeof CARGOS)[number];

export const FAMILIAR_TIPOS = ["Cônjuge", "Filho", "Neto", "Bisneto"] as const;
export type FamiliarTipo = (typeof FAMILIAR_TIPOS)[number];

export const AGENDA_STATUS = ["agendado", "cancelado"] as const;
export type AgendaStatus = (typeof AGENDA_STATUS)[number];

export function parseTfFlag(value: unknown, label: string, defaultVal: "t" | "f" = "t"): "t" | "f" {
  if (value === null || value === undefined || value === "") return defaultVal;
  if (typeof value === "boolean") return value ? "t" : "f";
  const v = String(value).trim().toLowerCase();
  if (v === "t" || v === "true" || v === "1" || v === "s" || v === "sim") return "t";
  if (v === "f" || v === "false" || v === "0" || v === "n" || v === "nao" || v === "não")
    return "f";
  throw new Error(`${label} inválido (use S/N).`);
}

export function toPositiveInt(value: unknown, label: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    throw new Error(`${label} inválido.`);
  }
  return n;
}

export function parseOptionalDate(value: unknown, label: string): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw new Error(`${label} inválida (use YYYY-MM-DD).`);
  }
  return s;
}

export function parseDateTime(value: unknown, label: string): string {
  const s = String(value ?? "").trim();
  if (!s) throw new Error(`${label} obrigatório.`);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`${label} inválida.`);
  }
  return d.toISOString();
}

export function parseSexoMF(value: unknown): "M" | "F" | null {
  if (value === null || value === undefined || value === "") return null;
  const s = String(value).trim().toUpperCase();
  if (s === "M" || s === "F") return s;
  throw new Error("Sexo deve ser M ou F.");
}

export function parseCargo(value: unknown): Cargo {
  const s = String(value ?? "").trim();
  if ((CARGOS as readonly string[]).includes(s)) return s as Cargo;
  throw new Error("Cargo inválido.");
}

export function parseFamiliarTipo(value: unknown): FamiliarTipo {
  const s = String(value ?? "").trim();
  if ((FAMILIAR_TIPOS as readonly string[]).includes(s)) return s as FamiliarTipo;
  throw new Error("Tipo de familiar inválido.");
}

export function parseAgendaStatus(value: unknown): AgendaStatus {
  if (value === null || value === undefined || value === "") return "agendado";
  const s = String(value).trim().toLowerCase();
  if ((AGENDA_STATUS as readonly string[]).includes(s)) return s as AgendaStatus;
  throw new Error("Status da agenda inválido.");
}

export function parseTipocad(value: unknown): "F" | "J" {
  const v = String(value ?? "").trim().toUpperCase();
  if (v === "F" || v === "J") return v;
  throw new Error("Tipo de cadastro inválido (use F ou J).");
}
